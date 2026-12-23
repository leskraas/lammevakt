/** Asks the receiver about the farm's camera. Why it failed stays in the server's log, and the key is in neither. */
export async function askReceiver(path: string) {
  const { RECEIVER_URL = '', RECEIVER_KEY = '', CAMERA = 'cam-1' } = process.env
  const key = RECEIVER_KEY.trim()
  try {
    if (!URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL must be set to the receiver’s address')
    if (!/^[!-~]+$/.test(key)) throw new Error('RECEIVER_KEY must be set to the receiver’s key')
    const url = new URL(`/cameras/${CAMERA}/${path}`, RECEIVER_URL)
    const answer = await fetch(url, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000) })
    if (!answer.ok) throw new Error(`The receiver answered ${answer.status} to ${url.pathname}`)
    return answer
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
}
