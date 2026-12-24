import { alertKey, savePhone } from './api'

/** How long the app has to store the phone, from when the phone has said yes. */
const ALERT_PATIENCE = 10_000

/** Where the phone remembers the address the app has stored: a subscription alone does not say that the app has it. */
const STORED = 'varsler'

export async function areAlertsOn() {
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  return !!subscription && Notification.permission === 'granted' && localStorage.getItem(STORED) === subscription.endpoint
}

const mayAlert = async () => 'Notification' in window && 'PushManager' in window && (await Notification.requestPermission()) === 'granted'

/** Asks the phone, and has the app store it. False when the phone says no, and throws when it isn't stored. Call it in the tap itself, or an iPhone refuses to ask. */
export async function turnOn() {
  if (!(await mayAlert())) return false
  const signal = AbortSignal.timeout(ALERT_PATIENCE)
  const late = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  await Promise.race([subscribe(signal), late]) // the phone's own steps can't be given up on the way
  return true
}

async function subscribe(signal: AbortSignal) {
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
  await savePhone({ data: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth }, signal })
  localStorage.setItem(STORED, endpoint!)
}
