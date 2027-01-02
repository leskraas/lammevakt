import { getRequestUrl } from '@tanstack/react-start/server'
import { generateRequestDetails } from 'web-push'
import type { Device, Gap, Phone } from './api'
import { allPhones, findPhone, forgetPhones, markTold, phonesToTell, transact, type Blindness } from './db.server'
import { farmIsIn } from './door.server'
import { keyPair } from './keyPair.server'
import { isAboutLambs, nextPerson, tasksOf, titleFor, unansweredWords, wordsNow, type Rules } from './due'
import { takenAlert, type Alert as Due } from './lambing'
import { ANOTHER_NUMBER, type Read } from './lambings.server'
import { callOff, howItRings, ring } from './pushover.server'
import { perNight, type SilentTest } from './silentTest'
import { clockTime, duration, inNorway, MINUTE, timeOf } from './times'

/** What a phone gets. `sw.js` shows it as it is, and knows no kinds: one with the same `tag` takes the place of the one before. */
type Alert = {
  title: string
  body: string
  /** The page's strip looks up `gap`, and «Varsler» looks up `test`. A lambing has one of its own. */
  tag: 'gap' | 'test' | 'look' | 'report' | `lambing-${number}`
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
/** How long, in seconds, it keeps an alert for a phone without network: for as long as its words are true. A limit that is near soon isn't. */
const KEPT_FOR = { gap: 86_400, look: 86_400, report: 43_200, test: 600, lambing: 3_600, near: 600 }

/** The one way out to a phone. The push service sees only the address: what is in the alert is encrypted for the phone. */
async function send({ endpoint, p256dh, auth }: Phone, alert: Alert, kind: keyof typeof KEPT_FOR): Promise<'reached' | 'gone' | 'failed'> {
  const host = new URL(endpoint).host // the rest of the address is the phone's own, and must not be in the log
  try {
    const { headers, body } = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alert), {
      vapidDetails: { subject: `https://${getRequestUrl().host}`, ...keyPair() }, // the app's own address, never a person's
      TTL: KEPT_FOR[kind], urgency: 'high', topic: alert.tag,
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
  const said = await send(phone, { title: 'Prøvevarsel', body: `Varsler når fram til denne ${device}.`, tag: 'test', open: '/', id, at: Date.now() }, 'test')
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

/** Why nobody can look for lambs, as the receiver says it. `until`: when it is looked again, when that is known. */
export type Blind = Gap & { why: 'no answer' | 'unclear' | 'limit'; until: number | null }

const plain = (text: string) => text.replaceAll('\u00a0', ' ')
/** «37 min, 02:34–03:11», or from a day on «52 t 9 min, siden 4. april 20:08». */
function spanOf(from: number, to: number, now: number) {
  const since = clockTime(from, now - from)
  return `${duration(writtenBetween(from, to)).flat().join(' ')}, ${since === timeOf(from) ? `${since}–${timeOf(to)}` : `siden ${since}`}`
}

function gapWords({ from, to }: Gap, minutes: number, now: number) {
  return to === null ? [`Ingen bilder siden ${clockTime(from, now - from)}`, `Grense ${minutes} min uten bilder.`] : ['Bildene er tilbake', `Borte i ${spanOf(from, to, now)}.`]
}
function blindWords({ from, to, why, until }: Blind, now: number) {
  if (to !== null) return ['Leter etter lam igjen', `Lette ikke i ${spanOf(from, to, now)}.`]
  return [`Leter ikke etter lam siden ${clockTime(from, now - from)}`, {
    'no answer': 'Bildene kommer, men blir ikke sett på.',
    unclear: 'Bildene kommer, men det går ikke å se om det er lam i dem.',
    limit: `Dagens grense for kostnad er nådd.${until ? ` Igjen fra ${timeOf(until)}.` : ''}`,
  }[why]]
}

/** The phones this server has reached with the last alert of each kind. The database knows it too, unless it could not store it: then no phone rings each time the receiver asks. */
// Debt: another server of the app doesn't know, so while the database can be read and not written a phone may hear it once from each.
const heard = { gap: { id: '', phones: new Set<number>() }, look: { id: '', phones: new Set<number>() } }

/** Whether an alert could be sent now: the key pair is right, and the phones can be read. Sends none. */
export async function canTell() {
  keyPair()
  await phonesToTell('gap', 0, null, farmIsIn())
}

/** Tells the phones that want to know that nobody sees the barn, or that it is over, unless they have been told already. True when none is left to tell. One that fails is not told twice for another's sake: the receiver asks again (ADR 0011). */
async function tellOfBlindness(kind: Blindness, { from, to }: Gap, [title, body]: string[]): Promise<boolean> {
  keyPair() // without it nobody is told, also when no phone has alerts on
  const phones = await phonesToTell(kind, from, to, farmIsIn())
  const alert: Alert = { title: plain(title), body: plain(body), tag: kind, open: '/', id: to === null ? `${from}` : `${from}-${to}`, at: Date.now() }
  if (heard[kind].id !== alert.id) heard[kind] = { id: alert.id, phones: new Set() }
  const { phones: reachedBefore } = heard[kind]
  const { reached, failed } = await tell(phones.filter(({ id }) => !reachedBefore.has(id)), alert, kind)
  for (const id of reached) reachedBefore.add(id)
  const told = phones.map(({ id }) => id).filter((id) => reachedBefore.has(id))
  if (told.length) await markTold(kind, told, from, to)
  return !failed.length
}
/** The pictures have stopped, or are back. */
export const tellOfGap = (gap: Gap, minutes: number) => tellOfBlindness('gap', gap, gapWords(gap, minutes, Date.now()))
/** The pictures come, and nobody can look for lambs in them, or somebody can again. Those who want alerts about lambs hear it: they are the ones who rely on it. */
export const tellOfBlind = (blind: Blind) => tellOfBlindness('look', blind, blindWords(blind, Date.now()))

/** The silent test is passed, to everybody. Lamb alerts are still off. True when somebody has it. */
export async function tellReport({ found, lambs, falseANight, nights }: SilentTest): Promise<boolean> {
  keyPair()
  const alert: Alert = {
    title: `Lammevakt fant ${found} av ${lambs} lam`, body: `${perNight(falseANight!)} falske per natt på ${nights} netter. Lammevarsler er fortsatt av.`,
    tag: 'report', open: '/varsler/lam', id: `report-${Date.now()}`, at: Date.now(),
  }
  return (await tell(await allPhones(farmIsIn()), alert, 'report')).reached.length > 0
}

/** Only the owner turns alerts about new lambs on. Without it a lamb the camera finds is noted in silence. */
export const lambAlertsAreOn = () => (process.env.LAMB_ALERTS ?? '').trim() === 'yes'

/**
 * Does what is to be done with each alert about a lambing: sends it to those who lack it, to the next person when nobody has answered, and has the emergency alert
 * ring, asked about or called off. What came of each is stored at once. True when nothing is left that failed. Only for the clock, which lets one server at a time do it.
 */
export async function sendAlerts(state: Read, rules: Rules): Promise<boolean> {
  const all = state.alerts.map((alert) => ({ alert, tasks: tasksOf(state, alert, rules, Date.now()) })).filter(({ tasks }) => Object.values(tasks).some(Boolean))
  if (!all.length) return true
  const phones = await allPhones(farmIsIn())
  let isDone = true
  for (const { alert, tasks } of all) {
    if (tasks.callOff || tasks.ask) {
      try {
        const { confirmedAt, isOver } = tasks.callOff ? { ...(await callOff(alert.receipt!)), isOver: true } : await howItRings(alert.receipt!)
        // A confirmation there is an answer, as «Jeg tar den» is. Nobody knows whose.
        await transact([[`update alert set rings = not $2::boolean, answered_at = coalesce(answered_at, $3::timestamptz), stopped_at = coalesce(stopped_at, case when $3::timestamptz is not null then now() end) where id = $1`,
          [alert.id, isOver, confirmedAt ? new Date(confirmedAt).toISOString() : null]], ...(confirmedAt ? [ANOTHER_NUMBER] : [])])
        if (confirmedAt) continue
      } catch {
        isDone = false // and it is tried again, or the phone goes on ringing for nothing
      }
    }
    if ((tasks.send || tasks.again || tasks.ring) && !(await sendOne(state, alert, tasks, phones))) isDone = false
  }
  return isDone
}

type Phones = Awaited<ReturnType<typeof allPhones>>

async function sendOne(state: Read, due: Due, tasks: ReturnType<typeof tasksOf>, all: Phones): Promise<boolean> {
  const now = Date.now(), words = wordsNow(state, due, now), isLamb = isAboutLambs(due)
  const phones = all.filter(({ lambs, limits }) => (isLamb ? lambs : limits))
  const kind = isLamb || !/igjen til/.test(words.title) ? 'lambing' as const : 'near' as const
  const alert: Alert = {
    title: titleFor(state, { ...due, ...words }), body: words.body, tag: `lambing-${due.lambing}`, open: `/lamming/${due.lambing}`, id: `${due.id}`, at: now,
    picture: due.picture ? `/bilde/${due.picture}` : undefined,
  }
  const lacking = due.sent === undefined ? phones.filter(({ id }) => !due.got.includes(id)) : phones.filter(({ id }) => due.missing.includes(id))
  const [said, receipt] = await Promise.all([
    tasks.send ? tell(lacking, alert, kind) : { reached: [], failed: due.missing },
    tasks.ring ? ring(alert).catch(() => undefined) : undefined,
  ])
  let hasFailed = said.failed.length > 0 || (tasks.ring && !receipt), again: number | null = null
  if (tasks.again) {
    const next = nextPerson(state, due)!
    const once = await tell(phones.filter(({ person }) => person === next.id), { ...alert, id: `${due.id}-${next.id}`, body: [unansweredWords(state, due, next), ...(isLamb ? [] : [words.body])].join(' ') }, kind)
    // One who can't be reached is passed by when the one after is due.
    if (once.reached.length || now - due.sent! > 5 * MINUTE * (due.again.length + 2)) again = next.id
    else hasFailed = true
  }
  const isNobody = due.sent === undefined && !said.reached.length && !said.failed.length && !receipt && !tasks.ring
  const isFirst = due.sent === undefined
  await transact([[
    `update alert set got = got || $2::int[], missing = $3, sent_at = coalesce(sent_at, case when $4::boolean then now() end), title = case when $5::boolean then $6 else title end, body = case when $5::boolean then $7 else body end,
      receipt = coalesce($8, receipt), rings = rings or $8::text is not null, again = case when $9::int is null then again else again || $9::int end, not_sent = $10, stopped_at = case when $10 = 'nobody' then now() else stopped_at end where id = $1`,
    [due.id, said.reached, said.failed, said.reached.length > 0 || !!receipt, isFirst, words.title, words.body, receipt ?? null, again, isNobody ? 'nobody' : isFirst && !said.reached.length && !receipt ? 'failed' : null],
  ], ...(isFirst ? [ANOTHER_NUMBER] : [])])
  return !hasFailed
}

/** «Ola tar den», to everybody but Ola. Not tried again: the page says it too. */
export async function tellWhoTookIt(person: number, by: string, lambing: { id: number; name: string }, at: number) {
  const alert: Alert = { ...takenAlert(by, lambing.name, at), tag: `lambing-${lambing.id}`, open: `/lamming/${lambing.id}`, id: `${lambing.id}-${at}`, at: Date.now() }
  await tell((await allPhones(farmIsIn())).filter((phone) => phone.person !== person && (phone.lambs || phone.limits)), alert, 'lambing')
}

/** One alert to several phones at once. Gives the ids of those it reached, and of those it did not. One that is gone is forgotten. */
async function tell(phones: (Phone & { id: number })[], alert: Alert, kind: keyof typeof KEPT_FOR) {
  const said = await Promise.all(phones.map((phone) => send(phone, alert, kind)))
  const those = (what: (typeof said)[number]) => phones.filter((_, i) => said[i] === what), gone = those('gone')
  if (gone.length) await forgetPhones(gone.map(({ endpoint }) => endpoint))
  return { reached: those('reached').map(({ id }) => id), failed: those('failed').map(({ id }) => id) }
}
