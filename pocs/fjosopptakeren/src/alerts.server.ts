import { getRequestUrl } from '@tanstack/react-start/server'
import { generateRequestDetails } from 'web-push'
import type { Who } from './access.server'
import { read } from './db.server'
import { keyPair, publicKey } from './keyPair.server'
import { farmCamera, receiverKey } from './receiver.server'
import { dateAndTimeOf, duration, HOUR, MINUTE, timeOf } from './times'

/** What an alert says. It must be enough alone: an iPhone shows only this, and it can't be changed or taken back. */
type Alert = { title: string; body: string }
type PhoneRow = { id: number; endpoint: string; p256dh: string; auth: string }

/** A push service has this long, and all phones are asked at once: the receiver waits 20 seconds for all of it. */
const PUSH_PATIENCE = 5_000
const DB_PATIENCE = 3_000

/** Phones whose person has not been removed. One from before people had names has no person, and gets alerts too. */
const MAY_HEAR = `not exists (select from access join person on person.id = access.person where access.id = phone.access and person.removed_at is not null)`

/** Sends one alert. `gone`: the subscription has ended for good. Only the push service's name goes in the log: the address is a secret. */
async function push(phone: PhoneRow, says: Alert & { id?: string }, kind: 'pictures' | 'test'): Promise<'taken' | 'gone' | 'failed'> {
  const host = new URL(phone.endpoint).host
  try {
    const { endpoint, headers, body } = generateRequestDetails(
      { endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } },
      JSON.stringify({ ...says, tag: kind, open: '/' }),
      {
        vapidDetails: { subject: `https://${getRequestUrl({ xForwardedProto: true }).host}`, ...keyPair() },
        TTL: (kind === 'test' ? HOUR : 24 * HOUR) / 1000, // a phone that is off gets it when it is on again
        urgency: 'high',
        topic: kind, // a phone that is off gets only the newest
      },
    )
    const answer = await fetch(endpoint, { method: 'POST', headers: headers as Record<string, string>, body, redirect: 'manual', signal: AbortSignal.timeout(PUSH_PATIENCE) })
    await answer.body?.cancel()
    if (answer.ok) return 'taken'
    console.error(`An alert is not sent: ${host} answered ${answer.status}`)
    if (answer.status !== 404 && answer.status !== 410) return 'failed'
  } catch (error) {
    // The message can quote the address or the keys, so only the kind of fault.
    console.error(`An alert is not sent to ${host}:`, (error as Error).name, ((error as Error).cause as { code?: string } | undefined)?.code ?? '')
    return 'failed'
  }
  await read('A phone that is gone is not removed', 'delete from phone where id = $1', [phone.id], DB_PATIENCE).catch(() => {}) // the next alert finds it gone again
  return 'gone'
}

/** What the receiver tells: no picture from the camera since `from`, and none for `minutes`, or that they are back since `to`. */
export type Told = { from: number; to: number | null; minutes: number }

/** Reads the receiver's words, or null when they are not about a gap at the farm's camera. */
export function toTold(said: unknown): Told | null {
  if (typeof said !== 'object' || said === null) return null
  const { camera, from, to, minutes } = said as Record<string, unknown>
  const at = (text: unknown) => (typeof text === 'string' && /^\d{4}-\d\d-\d\dT/.test(text) ? Date.parse(text) : NaN)
  if (camera !== farmCamera() || !Number.isInteger(minutes) || (minutes as number) < 1) return null
  if (Number.isNaN(at(from)) || (to !== null && !(at(to) > at(from)))) return null
  return { from: at(from), to: to === null ? null : at(to), minutes: minutes as number }
}

/** The words of the blind alert, and of «Bildene er tilbake». A time over 20 hours ago has its date. */
export function wordsFor({ from, to, minutes }: Told, now = Date.now()): Alert {
  const isLongAgo = now - from > 20 * HOUR
  const since = isLongAgo ? dateAndTimeOf(from) : timeOf(from)
  if (to === null) return { title: `Ingen bilder siden ${since}`, body: `Grense ${minutes} min uten bilder.` }
  const whole = (at: number) => at - (at % MINUTE) // as the times are written, so that the sum is right
  const gone = duration(Math.max(MINUTE, whole(to) - whole(from))).map((part) => part.join(' ')).join(' ')
  return { title: 'Bildene er tilbake', body: `Borte i ${gone}, ${isLongAgo ? `siden ${since}` : `${since}–${timeOf(to)}`}.` }
}

/** What each phone was last told, for when the database can't store it: the receiver asks again, and this server then repeats nothing. */
const heard = new Map<number, string>()

/**
 * Tells every phone that has not heard it. Gives how many have been told, or null when some have not: then the receiver asks again.
 * A phone that is gone for good is forgotten, and holds nothing up.
 */
export async function tellPhones(told: Told): Promise<number | null> {
  keyPair() // without it no phone can be told, and none should look like it
  const [from, to] = [told.from, told.to].map((at) => at && new Date(at).toISOString())
  const about = `${from} ${to}`
  const phones = await read(
    'The phones are not read',
    `select id, endpoint, p256dh, auth, (told_from is not distinct from $1::timestamptz and ($2::timestamptz is null or told_to is not distinct from $2::timestamptz)) as knows
     from phone where ${MAY_HEAR}`,
    [from, to], DB_PATIENCE,
  ) as (PhoneRow & { knows: boolean })[]
  const says = wordsFor(told)
  const waiting = phones.filter(({ id, knows }) => !knows && heard.get(id) !== about)
  const answers = await Promise.all(waiting.map((phone) => push(phone, says, 'pictures')))
  const took = waiting.filter((_, i) => answers[i] === 'taken').map(({ id }) => id)
  for (const id of took) heard.set(id, about)
  const unstored = phones.filter(({ id, knows }) => !knows && heard.get(id) === about).map(({ id }) => id)
  if (unstored.length) {
    // They have heard it, so a failure here is no reason to tell them again.
    await read('What the phones were told is not stored', 'update phone set told_from = $1, told_to = $2 where id = any($3)', [from, to, unstored], DB_PATIENCE).catch(() => {})
  }
  const failed = answers.filter((answer) => answer === 'failed').length
  console.info(`Alert, ${to ? 'pictures back' : 'no pictures'}: ${phones.length} phones, ${took.length} told now, ${failed} not reached`)
  return failed ? null : phones.length - answers.filter((answer) => answer === 'gone').length
}

/** Sends the test alert to one phone. `gone`: it has to turn alerts on again. */
export async function sendTest(endpoint: string, id: string, isPc: boolean): Promise<'sent' | 'gone'> {
  keyPair()
  const [phone] = await read('The phone is not read', `select id, endpoint, p256dh, auth from phone where endpoint = $1 and ${MAY_HEAR}`, [endpoint]) as PhoneRow[]
  if (!phone) return 'gone'
  const answer = await push(phone, { title: 'Prøvevarsel', body: `Varsler når fram til ${isPc ? 'denne PC-en' : 'denne telefonen'}.`, id }, 'test')
  if (answer === 'failed') throw new Error('The test alert is not sent')
  return answer === 'taken' ? 'sent' : 'gone'
}

/**
 * Whether an alert to this phone would still get there: `lost` when the app has no such phone, `other key` when it is
 * subscribed with an earlier key pair, `no pair` while the setting is wrong. The phone then belongs to the one who asks.
 */
export async function standingOfPhone(endpoint: string, key: string | null, who: Who | undefined): Promise<'held' | 'lost' | 'other key' | 'no pair'> {
  try {
    if (key && key !== publicKey()) return 'other key'
  } catch {
    return 'no pair'
  }
  const [phone] = await read('The phone is not read', 'update phone set access = coalesce((select id from access where hash = $2), access) where endpoint = $1 returning id', [endpoint, who?.is === 'person' ? who.hash : null])
  return phone ? 'held' : 'lost'
}

export async function forgetPhone(endpoint: string) {
  await read('The phone is not removed', 'delete from phone where endpoint = $1', [endpoint])
}

/** After how many minutes without pictures the receiver has the phones told, or null when it doesn't: it is older than the alerts, or lacks the app's address. */
export async function alertLimit(): Promise<number | null> {
  const { RECEIVER_URL = '' } = process.env
  const key = receiverKey()
  try {
    if (!key || !URL.canParse(RECEIVER_URL)) throw new Error('RECEIVER_URL and RECEIVER_KEY must be set')
    const answer = await fetch(new URL('/alerts', RECEIVER_URL), { headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(4_000) })
    if (answer.status === 404) return null
    if (!answer.ok) throw new Error(`The receiver answered ${answer.status} to /alerts`)
    const { sends, minutes } = await answer.json()
    if (sends !== true) return null
    if (!Number.isInteger(minutes)) throw new Error('The receiver’s answer lacks the limit')
    return minutes
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
}
