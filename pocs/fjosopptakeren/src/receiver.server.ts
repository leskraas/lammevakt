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
export async function askReceiver<T>(path: string, read: (answer: Response) => Promise<T>, method = 'GET') {
  const { RECEIVER_URL = '' } = process.env
  const key = receiverKey()
  if (!key) throw new Error('No answer')
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    const url = new URL(path, RECEIVER_URL)
    const answer = await fetch(url, { method, headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000) })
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

/** A time the receiver gives. */
export function toTime(text: string | null | undefined) {
  const at = Date.parse(text ?? '')
  if (Number.isNaN(at)) throw new Error('The receiver’s answer lacks a time')
  return at
}

export type Counted = { state: 'in' } | { state: 'wrong' } | { state: 'refused'; until: number }

/** Has a try counted, for the whole farm. The receiver hears only whether the code was right, never the code. */
export const countTry = (right: boolean) =>
  askReceiver(right ? '/code/right' : '/code/wrong', async (response): Promise<Counted> => {
    const { answer, until } = await response.json()
    if (answer === 'refused') return { state: 'refused', until: toTime(until) }
    if (answer === (right ? 'in' : 'wrong')) return { state: answer }
    throw new Error('The receiver’s answer to a try makes no sense')
  }, 'POST')
