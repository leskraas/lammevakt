import { getRequestUrl } from '@tanstack/react-start/server'
import { changeWhoIsIn, read } from './db.server'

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
 * `known`: the statuses `read` knows what to do with.
 */
export async function askReceiver<T>(path: string, read: (answer: Response) => Promise<T>, method = 'GET', body?: object, patience = 5_000, known: number[] = []) {
  const { RECEIVER_URL = '' } = process.env
  const key = receiverKey()
  if (!key) throw new Error('No answer')
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    const url = new URL(path, RECEIVER_URL)
    const answer = await fetch(url, { method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(patience) })
    if (!answer.ok && !known.includes(answer.status)) throw new Error(`The receiver answered ${answer.status} to ${url.pathname}`)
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
    const { address, pass } = await answer.json(), { hostname, host } = new URL(process.env.RECEIVER_URL!)
    return `http://${address === hostname ? host : address}/kamera#${pass}` // by the same address, as on a developer's machine, the port is the same too
  }, 'POST', told)
}

/** A time the receiver gives. */
export function toTime(text: string | null | undefined) {
  const at = Date.parse(text ?? '')
  if (Number.isNaN(at)) throw new Error('The receiver’s answer lacks a time')
  return at
}

let isTold = false
/** Asks at `/access`, which a receiver from before the app doesn't have: then the answer is «old». */
const askAboutAccess = <T>(method: string, body: object, read: (said: any) => T, patience?: number) =>
  askReceiver('/access', async (answer): Promise<T | 'old'> => {
    if (answer.ok) return read(await answer.json())
    if (!isTold) console.error('The receiver is older than the app, so the database is asked who is in')
    isTold = true
    return 'old'
  }, method, body, patience, [404, 501])

/** The id of the access with this hash on the receiver's list, or null when it is not there. Throws without an answer. Not as patient as for a picture: the database is asked next, and the page must still say something in time. */
export const findOnReceiver = (hash: string) =>
  askAboutAccess('POST', { hash }, ({ access }): number | null => {
    if (access !== null && !Number.isInteger(access)) throw new Error('The receiver’s answer about an access makes no sense')
    return access
  }, 2_000)

/** Gives the receiver the lambings under way, and when it is to call (ADR 0013). An older one than it has changes nothing. Throws without an answer. */
export const giveLambings = (copy: { number: number; next: string | null; lambings: object[] }) =>
  askReceiver('/lambings', async (answer) => void (await answer.body?.cancel()), 'PUT', copy)

/** Gives the receiver the whole list. The answer is the number of the list it keeps, which is higher when it had a newer one. */
const giveList = (list: { number: number; accesses: Record<string, number> }) => askAboutAccess('PUT', list, ({ number }) => Number(number))

/** Gives the receiver the list as it is now. One that is too old to have any counts as told. Throws without an answer, and when it has not taken it. */
export async function tellReceiver() {
  const [list] = await read(
    'Who is in is not read',
    `select number::float8 as number, (select coalesce(json_object_agg(hash, access.id), '{}') from access join person on person.id = person_id where removed_at is null) as accesses from access_list`,
    [],
  )
  if (!list) return
  const kept = await giveList({ number: list.number, accesses: list.accesses })
  if (typeof kept === 'number' && !(kept >= list.number)) throw new Error('The receiver has not taken the list')
  await changeWhoIsIn('What the receiver has is not stored', ['update access_list set told = greatest(told, $1::bigint)', [list.number]])
}
