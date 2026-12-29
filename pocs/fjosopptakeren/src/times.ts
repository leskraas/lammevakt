export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const TEN = 10 * MINUTE
/** A gap: longer than this between two pictures, or since the last one. The receiver counts them the same way. */
export const LIMIT = 10 * MINUTE
/** Without a picture this long the farmer is alerted, and the page turns amber: what the receiver's own settings say, and 10 minutes while they are not known or it sends no alerts. */
export const alertLimit = (said: { alertMinutes: number | null } | null) => (said?.alertMinutes ?? 10) * MINUTE
/** A time longer ago than this has its date. */
const DATED = 20 * HOUR
/** How long a question may take to be answered, and a download under way may stand still, before it counts as no answer. The week's question gets twice this (tall.tsx). */
export const PATIENCE = 5_000

/** Whole units, rounded down: 8 s → [[8, 'sek']], 4 min → [[4, 'min']], 52 h 8 min → [[52, 't'], [8, 'min']]. */
export function duration(ms: number): [number, string][] {
  if (ms < MINUTE) return [[Math.max(0, Math.floor(ms / 1000)), 'sek']]
  const hours = Math.floor(ms / HOUR)
  const minutes = Math.floor(ms / MINUTE) % 60
  if (!hours) return [[minutes, 'min']]
  return minutes ? [[hours, 't'], [minutes, 'min']] : [[hours, 't']]
}

const inOslo = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', ...options })
const minutes = inOslo({ hour: '2-digit', minute: '2-digit' })
const seconds = inOslo({ hour: '2-digit', minute: '2-digit', second: '2-digit' })

const date = inOslo({ day: 'numeric', month: 'long' })
const hour = inOslo({ hour: '2-digit' })
/** «7. april», «06» and «06:41», in Norwegian time whatever the phone is set to. */
export const dateOf = (at: number) => date.format(at).replace(' ', '\u00a0')
export const hourOf = (at: number) => hour.format(at)
export const timeOf = (at: number) => minutes.format(at)
export const timeWithSecondsOf = (at: number) => seconds.format(at)
export const dateAndTimeOf = (at: number) => `${dateOf(at)} ${timeOf(at)}`

/** When a gap began: with its date when that was over a day ago. */
export const beganAt = (from: number, now: number) => (from < now - 24 * HOUR ? dateAndTimeOf : timeOf)(from)

/** The address of the ten minutes a time is in: «2027-04-07T00:20Z». In UTC, since 02:20 comes twice when the clocks go back. */
export const tenOf = (at: number) => `${new Date(Math.floor(at / TEN) * TEN).toISOString().slice(0, 16)}Z`
export function isTen(text: string) {
  const at = Date.parse(text)
  return !Number.isNaN(at) && tenOf(at) === text && text >= '0001' // the receiver has no year 0
}

/** Norwegian time, whatever the phone is set to, with the date when it is long ago. */
const when = (clock: Intl.DateTimeFormat) => (at: number, age: number) =>
  (age > DATED ? `${dateOf(at)} ` : '') + clock.format(at)
export const clockTime = when(minutes)
export const clockTimeWithSeconds = when(seconds)

const dateAndHour = inOslo({ year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric' })
/** The date and hour the clock in Norway shows, as numbers. The month is from 0, as in Date.UTC. */
export function inNorway(at: number) {
  const shown = Object.fromEntries(dateAndHour.formatToParts(at).map(({ type, value }) => [type, Number(value)]))
  return { year: shown.year, month: shown.month - 1, day: shown.day, hour: shown.hour }
}

/** Rows with the same `groupOf` their time, in the order each group first turns up. */
export function groupBy<Row extends { at: number }>(rows: Row[], groupOf: (at: number) => string | number) {
  const groups = new Map<string | number, Row[]>()
  for (const row of rows) {
    const group = groupOf(row.at)
    groups.set(group, [...(groups.get(group) ?? []), row])
  }
  return [...groups.values()]
}
