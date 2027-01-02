import { getRequestUrl } from '@tanstack/react-start/server'
import { generateRequestDetails } from 'web-push'
import type { Device, Gap, Phone } from './api'
import { findPhone, forgetPhones, markTold, phonesBut, phonesToTell, read, transact } from './db.server'
import { farmIsIn } from './door.server'
import { keyPair } from './keyPair.server'
import { takenAlert } from './lambing'
import { clockTime, duration, inNorway, MINUTE, timeOf } from './times'

/** What a phone gets. `sw.js` shows it as it is, and knows no kinds: one with the same `tag` takes the place of the one before. */
type Alert = {
  title: string
  body: string
  /** The page's strip looks up `gap`, and «Varsler» looks up `test`. A lambing has one of its own. */
  tag: 'gap' | 'test' | `lambing-${number}`
  /** The page a tap opens. */
  open: string
  /** What it is about, for the page to know it by. */
  id: string
  /** When it was sent. */
  at: number
  /** The address of a picture that a phone which can show one fetches itself. */
  picture?: string
}

/** How long a push service may take. */
const PATIENCE = 5_000
/** How long, in seconds, it keeps an alert for a phone without network. */
const keptFor = (tag: Alert['tag']) => (tag === 'gap' ? 86_400 : tag === 'test' ? 600 : 3_600)

/** The one way out to a phone. The push service sees only the address: what is in the alert is encrypted for the phone. */
async function send({ endpoint, p256dh, auth }: Phone, alert: Alert): Promise<'reached' | 'gone' | 'failed'> {
  const host = new URL(endpoint).host // the rest of the address is the phone's own, and must not be in the log
  try {
    const { headers, body } = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alert), {
      vapidDetails: { subject: `https://${getRequestUrl().host}`, ...keyPair() }, // the app's own address, never a person's
      TTL: keptFor(alert.tag), urgency: 'high', topic: alert.tag,
    })
    const answer = await fetch(endpoint, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(PATIENCE) })
    await answer.body?.cancel()
    if (answer.ok) return 'reached'
    const isGone = answer.status === 404 || answer.status === 410
    console.error(`An alert did not reach a phone: ${host} answered ${answer.status}${isGone ? ', so the phone is forgotten' : ''}`)
    return isGone ? 'gone' : 'failed'
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: string } }
    console.error(`An alert did not reach a phone: ${host} gave no answer (${cause?.code ?? name})`)
    return 'failed'
  }
}

/** One test alert to the phone at this address, when it is stored as the asker's own. */
export async function sendTest({ endpoint, id, device }: { endpoint: string; id: string; device: Device }, access?: number): Promise<{ sent: boolean }> {
  const phone = await findPhone(endpoint, access)
  if (!phone) return { sent: false }
  const said = await send(phone, { title: 'Prøvevarsel', body: `Varsler når fram til denne ${device}.`, tag: 'test', open: '/', id, at: Date.now() })
  if (said === 'gone') await forgetPhones([endpoint])
  return { sent: said === 'reached' }
}

/** How long it is from the one time to the other as they are written, which the hour the clocks are moved changes. */
function writtenBetween(from: number, to: number) {
  const written = (at: number) => {
    const { year, month, day, hour } = inNorway(at)
    return Date.UTC(year, month, day, hour, Math.floor(at / MINUTE) % 60)
  }
  const long = written(to) - written(from)
  return long > 0 ? long : to - from // the clock went back in the middle of it
}

function wordsOf({ from, to }: Gap, minutes: number, now: number) {
  const since = clockTime(from, now - from)
  const [title, body] = to === null
    ? [`Ingen bilder siden ${since}`, `Grense ${minutes} min uten bilder.`]
    : ['Bildene er tilbake', `Borte i ${duration(writtenBetween(from, to)).flat().join(' ')}, ${since === timeOf(from) ? `${since}–${timeOf(to)}` : `siden ${since}`}.`]
  return { title: title.replaceAll('\u00a0', ' '), body: body.replaceAll('\u00a0', ' ') }
}

/** The phones this server has reached with the last gap's alert. The database knows it too, unless it could not store it: then no phone rings each time the receiver asks. */
// Debt: another server of the app doesn't know, so while the database can be read and not written a phone may hear it once from each.
let heard = { id: '', phones: new Set<number>() }

/** Whether an alert could be sent now: the key pair is right, and the phones can be read. Sends none. */
export async function canTell() {
  keyPair()
  await phonesToTell(0, null, farmIsIn())
}

/** Tells every phone with alerts on about a gap, or that it is over, unless it has been told already. True when none is left to tell. One that fails is not told twice for another's sake: the receiver asks again (ADR 0011). */
export async function tellOfGap(gap: Gap, minutes: number): Promise<boolean> {
  keyPair() // without it nobody is told, also when no phone has alerts on
  const { from, to } = gap, now = Date.now()
  const phones = await phonesToTell(from, to, farmIsIn())
  const alert: Alert = { ...wordsOf(gap, minutes, now), tag: 'gap', open: '/', id: to === null ? `${from}` : `${from}-${to}`, at: now }
  if (heard.id !== alert.id) heard = { id: alert.id, phones: new Set() }
  const { phones: reachedBefore } = heard
  const said = await Promise.all(phones.map(async (phone) => {
    if (reachedBefore.has(phone.id)) return 'reached'
    const became = await send(phone, alert)
    if (became === 'reached') reachedBefore.add(phone.id)
    return became
  }))
  const those = (what: (typeof said)[number]) => phones.filter((_, i) => said[i] === what)
  const reached = those('reached'), gone = those('gone')
  if (reached.length) await markTold(reached.map(({ id }) => id), from, to)
  if (gone.length) await forgetPhones(gone.map(({ endpoint }) => endpoint))
  return !those('failed').length
}

/** Only the owner turns alerts about new lambs on. Without it a lamb the camera finds is noted in silence. */
export const lambAlertsAreOn = () => (process.env.LAMB_ALERTS ?? '').trim() === 'yes'

/** Sends every alert about a lambing that is due and not sent. True when none is left. A phone that has one is not told twice for another's sake. */
// Debt: the clock's moments, who is next and the emergency alert come with the timers.
export async function sendDue(): Promise<boolean> {
  const due = await read('The alerts are not read', `select id, lambing_id, key, title, body, picture, got from alert where sent_at is null and stopped_at is null and due_at <= now() order by id`, [])
  if (!due.length) return true
  keyPair()
  const phones = await phonesBut(null, farmIsIn())
  let isDone = true
  for (const { id, lambing_id, key, title, body, picture, got } of due) {
    const alert: Alert = { title, body, tag: `lambing-${lambing_id}`, open: `/lamming/${lambing_id}`, id: key, at: Date.now(), picture: picture ? `/bilde/${picture}` : undefined }
    const said = await tell(phones.filter((phone) => !got.includes(phone.id)), alert)
    if (said.failed) isDone = false
    await transact([['update alert set got = got || $2::int[], sent_at = case when $3::boolean then now() end where id = $1', [id, said.reached, !said.failed]]])
  }
  return isDone
}

/** «Ola tar den», to everybody but Ola. Not tried again: the page says it too. */
export async function tellWhoTookIt(person: number, by: string, lambing: { id: number; name: string }, at: number) {
  const alert: Alert = { ...takenAlert(by, lambing.name, at), tag: `lambing-${lambing.id}`, open: `/lamming/${lambing.id}`, id: `${lambing.id}-${at}`, at: Date.now() }
  await tell(await phonesBut(person, farmIsIn()), alert)
}

/** One alert to several phones at once. Gives the ids of those it reached, and how many it did not. One that is gone is forgotten. */
async function tell(phones: Awaited<ReturnType<typeof phonesBut>>, alert: Alert) {
  const said = await Promise.all(phones.map((phone) => send(phone, alert)))
  const gone = phones.filter((_, i) => said[i] === 'gone')
  if (gone.length) await forgetPhones(gone.map(({ endpoint }) => endpoint))
  return { reached: phones.filter((_, i) => said[i] === 'reached').map(({ id }) => id), failed: said.filter((one) => one === 'failed').length }
}
