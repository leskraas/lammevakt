import { getRequestUrl } from '@tanstack/react-start/server'

/** The key the app and the receiver share, or null when the setting is wrong. Then only the log says why. */
export function receiverKey() {
  const key = (process.env.RECEIVER_KEY ?? '').trim()
  if (/^[!-~]+$/.test(key)) return key
  console.error('RECEIVER_KEY must be set to the receiver’s key')
  return null
}

/**
 * Asks the receiver at `path`, and reads the answer's body with `read`, so that a body that stops halfway
 * or makes no sense is no answer either. Why it failed stays in the server's log, and the key is in neither.
 */
export async function askReceiver<T>(path: string, read: (answer: Response) => Promise<T>, method = 'GET', body?: object) {
  const { RECEIVER_URL = '' } = process.env
  const key = receiverKey()
  if (!key) throw new Error('No answer')
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    const url = new URL(path, RECEIVER_URL)
    const answer = await fetch(url, { method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000) })
    if (!answer.ok) throw new Error(`The receiver answered ${answer.status} to ${url.pathname}`)
    return await read(answer)
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
}

/** The machine's name, which the camera uploads to as well. */
export const receiverHost = () => new URL(process.env.RECEIVER_URL ?? '').hostname

export const farmCamera = () => process.env.CAMERA ?? 'cam-1'

/** Asks about the farm's camera. */
export const askCamera = <T>(path: string, read: (answer: Response) => Promise<T>) =>
  askReceiver(`/cameras/${farmCamera()}/${path}`, read)

/**
 * The receiver's page that sets the camera up from the phone, with a new pass after the `#`, which no server is sent (ADR 0007).
 * The camera gets the receiver's host name from here, so that the machine can be swapped (ADR 0002).
 */
export const helperPageUrl = () => {
  const told = { host: URL.parse(process.env.RECEIVER_URL ?? '')?.hostname, app: getRequestUrl({ xForwardedProto: true }).origin }
  return askReceiver(`/cameras/${farmCamera()}/pass`, async (answer) => {
    const { address, pass } = await answer.json()
    return `http://${address}/kamera#${pass}`
  }, 'POST', told)
}

/** A time the receiver gives. */
export function toTime(text: string | null | undefined) {
  const at = Date.parse(text ?? '')
  if (Number.isNaN(at)) throw new Error('The receiver’s answer lacks a time')
  return at
}

/** How long the receiver may take about who is in. The database can answer instead, and the page waits for both. */
const LIST_PATIENCE = 2_000

/** Asks the receiver about its list of who is in. `old`: a receiver from before it had one. `silent`: no answer, and the log says why. The hash stands in the body, so no address holds one. */
async function askAboutList(method: 'POST' | 'PUT', body: object): Promise<Record<string, unknown> | null | 'old' | 'silent'> {
  const { RECEIVER_URL = '' } = process.env
  const key = receiverKey()
  if (!key) return 'silent'
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    const answer = await fetch(new URL('/access', RECEIVER_URL), {
      method, body: JSON.stringify(body), headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(LIST_PATIENCE),
    })
    if (answer.status === 404 || answer.status === 501) return 'old' // it knows neither the address nor PUT
    if (!answer.ok) throw new Error(`The receiver answered ${answer.status} to ${method} /access`)
    return await answer.json()
  } catch (error) {
    console.error(error)
    return 'silent'
  }
}

/** Whether the receiver has this access on its list. False is no «no»: the list may be older than the access. */
export async function isOnReceiversList(hash: string) {
  const said = await askAboutList('POST', { hash })
  return typeof said === 'object' && said?.in === true
}

/** Gives the receiver the whole list. It keeps the one with the highest number. `old`: it keeps no list, so nobody gets in by one. */
export async function giveReceiverList(number: number, hashes: string[]): Promise<'told' | 'old' | 'silent'> {
  const said = await askAboutList('PUT', { number, hashes })
  if (typeof said === 'string') return said
  return Number(said?.number) >= number ? 'told' : 'silent'
}
