import { createServerFn } from '@tanstack/react-start'
import { isPc } from './access'
import { alertLimit, forgetPhone, sendTest, standingOfPhone } from './alerts.server'
import { alertKey, savePhone } from './api'
import { HOUR } from './times'

const isAddress = (text: unknown): text is string => typeof text === 'string' && text.length <= 2_000 && URL.canParse(text)
function toAddress(endpoint: string) {
  if (!isAddress(endpoint)) throw new Error('Not a phone')
  return endpoint
}

const stillHeld = createServerFn({ method: 'POST' })
  .validator(({ endpoint, key }: { endpoint: string; key: string | null }) => ({ endpoint: toAddress(endpoint), key: typeof key === 'string' ? key : null }))
  .handler(({ data, context }) => standingOfPhone(data.endpoint, data.key, context.who))
const forget = createServerFn({ method: 'POST' }).validator(toAddress).handler(({ data }) => forgetPhone(data))
const sendMeATest = createServerFn({ method: 'POST' })
  .validator(({ endpoint, id, isPc }: { endpoint: string; id: string; isPc: boolean }) => {
    if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) throw new Error('Not a test')
    return { endpoint: toAddress(endpoint), id, isPc: isPc === true }
  })
  .handler(({ data }) => sendTest(data.endpoint, data.id, data.isPc))
/** After how many minutes without pictures an alert comes, or null when the receiver doesn't ask for any yet. */
export const limitOfAlerts = createServerFn().handler(() => alertLimit())

/** How long the app has to store the phone, from when the phone has said yes. */
const ALERT_PATIENCE = 10_000
/** How long a page waits for whether alerts still get here, before it believes what the phone remembers. */
const CHECK_PATIENCE = 2_000

/** Where the phone remembers the address the app has stored: a subscription alone does not say that the app has it. */
const STORED = 'varsler'

/** How it is on this phone. `safari`: an iPhone that must have the app on its Home Screen first. `old`: an iPhone from before web push. */
export type Alerts = 'on' | 'off' | 'blocked' | 'safari' | 'old' | 'none'

const canAlert = () => 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window

export async function alertsNow(): Promise<Alerts> {
  if (!canAlert()) {
    const { standalone, userAgent } = navigator as Navigator & { standalone?: boolean }
    if (standalone === undefined) return 'none' // not Apple's phone or tablet
    const [, major, minor] = (/OS (\d+)_(\d+)/.exec(userAgent) ?? /Version\/(\d+)\.(\d+)/.exec(userAgent) ?? []).map(Number)
    return standalone || major < 16 || (major === 16 && minor < 4) ? 'old' : 'safari'
  }
  if (Notification.permission === 'denied') return 'blocked'
  return (await areAlertsOn()) ? 'on' : 'off'
}

/** The app can't send now, as it has no working key pair. The phone keeps its subscription for when it has. */
let hasNoPair = false

/** Whether alerts get to this phone, as far as the phone and the app know. */
export async function areAlertsOn() {
  await Promise.race([check(HOUR), new Promise((late) => setTimeout(late, CHECK_PATIENCE))])
  const subscription = await subscriptionNow()
  return !!subscription && !hasNoPair && Notification.permission === 'granted' && localStorage.getItem(STORED) === subscription.endpoint
}

async function subscriptionNow() {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

let checking: Promise<void> | undefined
let checkedAt = -Infinity
/** Asks the app whether it still has this phone, unless it was asked less than `age` ago. A phone that thinks alerts are on, and is wrong, is the worst that can happen. */
export function check(age: number) {
  if (checking) return checking
  if (!canAlert() || !localStorage.getItem(STORED) || Notification.permission !== 'granted' || performance.now() - checkedAt < age) return Promise.resolve()
  return (checking = checkNow().then(() => { checkedAt = performance.now() }, () => {}).finally(() => (checking = undefined))) // no answer: what we knew stands
}

async function checkNow() {
  const signal = AbortSignal.timeout(ALERT_PATIENCE)
  void navigator.serviceWorker.register('/sw.js').catch(() => {}) // a phone from before the alerts has one that does nothing
  const subscription = await subscriptionNow()
  const wasStored = localStorage.getItem(STORED)
  if (subscription) {
    const said = await stillHeld({ data: { endpoint: subscription.endpoint, key: keyOf(subscription) }, signal })
    hasNoPair = said === 'no pair'
    if (hasNoPair || localStorage.getItem(STORED) !== wasStored) return // turned off meanwhile
    if (said === 'other key') return localStorage.removeItem(STORED) // off, until the farmer turns them on with the new one
    if (said === 'held') return localStorage.setItem(STORED, subscription.endpoint)
    await subscription.unsubscribe() // the push service may have ended it, and would give the same one back
  }
  await subscribe(signal, () => localStorage.getItem(STORED) === wasStored)
}

/** The public key it was made with, as the app writes it. Not every browser says. */
function keyOf({ options }: PushSubscription) {
  const key = options?.applicationServerKey
  return key ? btoa(String.fromCharCode(...new Uint8Array(key))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') : null
}

/** Asks the phone, and has the app store it. False when the phone says no, and throws when it isn't stored. Call it in the tap itself, or an iPhone refuses to ask. */
export async function turnOn() {
  if (!canAlert() || (await Notification.requestPermission()) !== 'granted') return false
  await checking
  const signal = AbortSignal.timeout(ALERT_PATIENCE)
  const late = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  await Promise.race([subscribe(signal), late]) // the phone's own steps can't be given up on the way
  hasNoPair = false
  checkedAt = performance.now()
  return true
}

async function subscribe(signal: AbortSignal, isWanted = () => true) {
  const applicationServerKey = await alertKey({ signal })
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const ask = () => pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
  const subscription = await ask().catch(async (error) => {
    if (error.name !== 'InvalidStateError') throw error
    await (await pushManager.getSubscription())?.unsubscribe() // it was made with an earlier key pair
    return ask()
  })
  const { endpoint, keys } = subscription.toJSON()
  if (!isWanted()) return void (await subscription.unsubscribe())
  await savePhone({ data: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth }, signal })
  if (isWanted()) localStorage.setItem(STORED, endpoint!)
}

/** Either is enough: a push service refuses an ended subscription, and the app then forgets the phone. Throws when both fail, for then alerts still come. */
export async function turnOff() {
  await checking
  const subscription = await subscriptionNow()
  if (subscription) {
    await Promise.any([
      subscription.unsubscribe().then((isEnded) => { if (!isEnded) throw new Error('Not ended') }),
      forget({ data: subscription.endpoint, signal: AbortSignal.timeout(ALERT_PATIENCE) }),
    ])
  }
  localStorage.removeItem(STORED)
}

/** The last test alert from this phone: when the push service took it, and when it was here. */
export type Test = { id: string; sentAt: number; cameAt?: number }
const TEST = 'prøvevarsel'

/** Has the app send this phone a test alert. Throws when it is not sent. */
export async function sendTestAlert(): Promise<Test> {
  const id = crypto.randomUUID()
  for (const isLast of [false, true]) {
    const endpoint = (await subscriptionNow())?.endpoint
    if (endpoint && (await sendMeATest({ data: { endpoint, id, isPc: isPc() }, signal: AbortSignal.timeout(ALERT_PATIENCE) })) === 'sent') break
    if (isLast) throw new Error('Not sent')
    await check(0) // the subscription had ended: this makes a new one
  }
  const test = { id, sentAt: Date.now() }
  localStorage.setItem(TEST, JSON.stringify(test))
  return (await lastTest()) ?? test
}

/** The last test, with whether it has come: the service worker writes that down (public/sw.js), also while no page is open. */
export async function lastTest(): Promise<Test | undefined> {
  try {
    const test: Test = JSON.parse(localStorage.getItem(TEST) ?? '')
    if (!test.cameAt) {
      const came = await (await (await caches.open('varsler')).match('/varsler/kom'))?.json()
      if (came?.id !== test.id) return test
      test.cameAt = came.at
      if (JSON.parse(localStorage.getItem(TEST) ?? '').id === test.id) localStorage.setItem(TEST, JSON.stringify(test))
    }
    return test
  } catch {
    return undefined // none, or a browser that keeps nothing
  }
}
