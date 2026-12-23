/**
 * Asks the receiver about the farm's camera, and reads the answer's body with `read`, so that a body that stops halfway
 * or makes no sense is no answer either. Why it failed stays in the server's log, and the key is in neither.
 */
export async function askReceiver<T>(path: string, read: (answer: Response) => Promise<T>) {
  const { RECEIVER_URL = '', RECEIVER_KEY = '', CAMERA = 'cam-1' } = process.env
  const key = RECEIVER_KEY.trim()
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    if (!/^[!-~]+$/.test(key)) throw new Error('RECEIVER_KEY must be set to the receiver’s key')
    const url = new URL(`/cameras/${CAMERA}/${path}`, RECEIVER_URL)
    const answer = await fetch(url, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000) })
    if (!answer.ok) throw new Error(`The receiver answered ${answer.status} to ${url.pathname}`)
    return await read(answer)
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
}
