import { getRequestUrl } from '@tanstack/react-start/server'

// The emergency alert (ADR 0014): Pushover rings the one the owner has set up every minute, until somebody confirms it there or we call it off.
// It sees the words of an alert, and never a picture.

const ADDRESS = 'https://api.pushover.net'
const PATIENCE = 5_000
/** Seconds: every minute, for 50 minutes. A test stops by itself after 5. */
const EVERY = 60, FOR_LONG = 3_000, TEST_FOR = 300

function settings() {
  const token = (process.env.PUSHOVER_TOKEN ?? '').trim(), user = (process.env.PUSHOVER_USER ?? '').trim()
  return token && user ? { token, user } : null
}
/** Only the owner turns it on, with both settings. */
export const emergencyIsOn = () => settings() !== null

/** Only a stand-in on this machine takes its place. */
const address = () => (/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.PUSHOVER_STAND_IN ?? '') ? process.env.PUSHOVER_STAND_IN! : ADDRESS)

let last: Promise<unknown> = Promise.resolve()
/** One question to Pushover at a time, as it asks for. Throws without a yes. The log never has the keys or the receipt. */
function ask(what: string, path: string, body?: Record<string, string | number>): Promise<Record<string, unknown>> {
  const mine = last.then(async () => {
    try {
      const answer = await fetch(`${address()}/1/${path}`, { method: body ? 'POST' : 'GET', body: body && new URLSearchParams(Object.entries(body).map(([name, value]) => [name, `${value}`])), redirect: 'error', signal: AbortSignal.timeout(PATIENCE) })
      const said = await answer.json().catch(() => null)
      if (!answer.ok || said?.status !== 1) throw new Error(`answered ${answer.status}`)
      return said
    } catch (error) {
      const { name, message, cause } = error as Error & { cause?: { code?: string } }
      console.error(`The emergency alert is not ${what}: Pushover ${message.startsWith('answered') ? message : `gave no answer (${cause?.code ?? name})`}`)
      throw new Error('No answer from Pushover')
    }
  })
  last = mine.catch(() => {})
  return mine
}

/** Starts the ringing, and gives the receipt it is asked about and called off with. */
export async function ring({ title, body }: { title: string; body: string }, isTest = false): Promise<string> {
  const { token, user } = settings()!
  const { receipt } = await ask('sent', 'messages.json', {
    token, user, title, message: body, priority: 2, retry: EVERY, expire: isTest ? TEST_FOR : FOR_LONG,
    url: getRequestUrl({ xForwardedProto: true }).origin, url_title: 'Åpne Lammevakt', // no lambing in it, and it opens nothing for a stranger
  })
  if (typeof receipt !== 'string' || !/^\w+$/.test(receipt)) throw new Error('No receipt from Pushover')
  return receipt
}

/** How it goes: when somebody confirmed it, and whether it has stopped. */
export async function howItRings(receipt: string): Promise<{ confirmedAt?: number; isOver: boolean }> {
  const { acknowledged, acknowledged_at, expired } = await ask('asked about', `receipts/${receipt}.json?token=${encodeURIComponent(settings()!.token)}`)
  return { confirmedAt: acknowledged === 1 ? Number(acknowledged_at) * 1_000 : undefined, isOver: acknowledged === 1 || expired === 1 }
}

/** Calls it off. First it is asked once more whether somebody confirmed it: confirming and then logging a lamb at once is the usual order. */
export async function callOff(receipt: string): Promise<{ confirmedAt?: number }> {
  const { confirmedAt, isOver } = await howItRings(receipt)
  if (!isOver) await ask('called off', `receipts/${receipt}/cancel.json`, { token: settings()!.token })
  return { confirmedAt }
}
