import { isComputer } from './access'
import { alertKey, dropPhone, savePhone, testAlert, type Device } from './api'

/** How long the app has to store the phone, from when the phone has said yes. */
const ALERT_PATIENCE = 10_000
/** How long it has to send a test: the push service has 5 seconds of it. */
const TEST_PATIENCE = 12_000

/** Where the phone remembers the address the app last said that it has: a subscription alone does not say so. */
const STORED = 'varsler'

const listeners = new Set<() => void>()
const changed = () => { for (const listener of listeners) listener() }
/** Calls when something here may have changed: alerts turned on or off, or one that has come. */
export function onChange(listener: () => void) {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  listeners.add(listener)
  container?.addEventListener('message', listener)
  return () => {
    listeners.delete(listener)
    container?.removeEventListener('message', listener)
  }
}

export const thisDevice = (): Device => (isComputer() ? 'PC-en' : 'telefonen')

const registered = () => navigator.serviceWorker?.getRegistration()
/** The phone's subscription, when it still allows alerts. */
const subscriptionNow = async () => ('Notification' in window && Notification.permission === 'granted' && (await (await registered())?.pushManager?.getSubscription())) || null
/** The one that alerts come to: the app has said that it has it. */
async function keptSubscription() {
  const subscription = await subscriptionNow()
  return subscription && localStorage.getItem(STORED) === subscription.endpoint ? subscription : null
}

/** In `pnpm demo` the stand-in phone of this browser has alerts on, until they are turned off (src/StandIn.tsx). */
export const STAND_IN = { service: import.meta.env.VITE_STAND_IN as string | undefined, kept: 'stedfortreder', off: 'av' }
const standIn = (): string | undefined => {
  const kept = STAND_IN.service && localStorage.getItem(STAND_IN.kept)
  return kept && kept !== STAND_IN.off ? JSON.parse(kept).endpoint : undefined
}

/** The address alerts to this phone go to, when it gets any. */
export const myAddress = async () => standIn() ?? (await keptSubscription())?.endpoint
/** Whether this phone gets alerts: it allows them, and the app last said that it can send them. */
export const areAlertsOn = async () => !!(await myAddress())

/** What stands in the way of turning alerts on. `home`: an iPhone gives them only to an app on the Home Screen. */
export type Hindrance = 'blocked' | 'home' | 'old' | 'none'
export function hindrance(): Hindrance | undefined {
  const can = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
  if (can) return Notification.permission === 'denied' ? 'blocked' : undefined
  const { userAgent, maxTouchPoints } = navigator
  const isPad = /Macintosh/.test(userAgent) && maxTouchPoints > 1 // it says that it is a Mac, and has only Safari's version
  if (!isPad && !/iPhone|iPad|iPod/.test(userAgent)) return 'none'
  const [, major, minor = 0] = (/ OS (\d+)_(\d+)/.exec(isPad ? '' : userAgent) ?? /Version\/(\d+)\.(\d+)/.exec(userAgent) ?? []).map(Number)
  if (major && (major < 16 || (major === 16 && minor < 4))) return 'old'
  return (navigator as { standalone?: boolean }).standalone ? 'none' : 'home'
}

const toText = (key: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(key))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

function save(subscription: PushSubscription, signal: AbortSignal) {
  const { endpoint, keys } = subscription.toJSON(), key = subscription.options?.applicationServerKey
  return savePhone({ data: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth, key: key ? toText(key) : undefined }, signal })
}

/** The app is being told that the phone has turned alerts off. */
let leaving: Promise<unknown> | undefined

/** Asks the phone, and has the app store it. `dismissed`: the phone's question was not answered. Throws when it isn't stored. Call it in the tap itself, or an iPhone refuses to ask. */
export async function turnOn(): Promise<'on' | 'dismissed' | 'blocked'> {
  if (STAND_IN.service) return localStorage.removeItem(STAND_IN.kept), 'on'
  const said = await Notification.requestPermission()
  if (said !== 'granted') {
    changed()
    return said === 'denied' ? 'blocked' : 'dismissed'
  }
  const signal = AbortSignal.timeout(ALERT_PATIENCE)
  const late = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  await Promise.race([subscribe(signal), late]) // the phone's own steps can't be given up on the way
  changed()
  return 'on'
}

async function subscribe(signal: AbortSignal) {
  await leaving // or the app could forget the phone after it has stored it
  const applicationServerKey = await alertKey({ signal })
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const ask = () => pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
  const subscription = await ask().catch(async (error) => {
    if (error.name !== 'InvalidStateError') throw error
    await (await pushManager.getSubscription())?.unsubscribe() // it was made with an earlier key pair
    return ask()
  })
  const { stored } = await save(subscription, signal)
  if (!stored) throw new Error('Not stored')
  localStorage.setItem(STORED, subscription.endpoint)
}

/** Off at once, also without contact. Then the push service says that the phone is gone, and the app forgets it. */
export async function turnOff() {
  const drawn = standIn()
  if (drawn) {
    localStorage.setItem(STAND_IN.kept, STAND_IN.off)
    changed()
    return void (await dropPhone({ data: drawn }))
  }
  const found = subscriptionNow()
  localStorage.removeItem(STORED)
  changed()
  const subscription = await found
  if (!subscription) return
  leaving = Promise.allSettled([subscription.unsubscribe(), dropPhone({ data: subscription.endpoint, signal: AbortSignal.timeout(5_000) })])
}

/** A phone with alerts on sends its address again, so that one the app has lost is stored. When the app says no, they are off. Without an answer the last word stands. */
export async function confirmAlerts() {
  const subscription = await keptSubscription()
  if (!subscription) return
  const said = await save(subscription, AbortSignal.timeout(ALERT_PATIENCE)).catch(() => undefined)
  if (said?.stored !== false || localStorage.getItem(STORED) !== subscription.endpoint) return
  localStorage.removeItem(STORED)
  changed()
}

/** Sends a test to this phone. Throws when it isn't sent. */
export async function sendTest(id: string) {
  const endpoint = await myAddress()
  const said = endpoint === undefined ? undefined : (await testAlert({ data: { endpoint, id, device: thisDevice() }, signal: AbortSignal.timeout(TEST_PATIENCE) }))
  if (!said?.sent) throw new Error('Not sent')
}

/** An alert this phone has shown: what it was about, and when it was sent and shown. */
export type Shown = { id: string; at: number; shownAt: number }
/** What `public/sw.js` does, for the stand-in phone. */
export async function keepShown(tag: string, shown: Shown) {
  await (await caches.open(STORED)).put(`/${tag}`, Response.json(shown)).catch(() => {})
  changed()
}
/** The last one shown with this tag, as `public/sw.js` keeps it. */
export async function lastShown(tag: 'gap' | 'test'): Promise<Shown | undefined> {
  try {
    return await (await caches.match(`/${tag}`, { cacheName: STORED }))?.json()
  } catch {} // a browser that keeps nothing
}
