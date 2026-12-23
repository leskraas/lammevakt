export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const TEN = 10 * MINUTE
/** Without a picture this long, the page can't see the barn. */
export const LIMIT = 10 * MINUTE
/** How long a question may take to be answered, and a download under way may stand still, before it counts as no answer. */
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

/** The address of the ten minutes a time is in: «2027-04-07T00:20Z». In UTC, since 02:20 comes twice when the clocks go back. */
export const tenOf = (at: number) => `${new Date(Math.floor(at / TEN) * TEN).toISOString().slice(0, 16)}Z`
export function isTen(text: string) {
  const at = Date.parse(text)
  return !Number.isNaN(at) && tenOf(at) === text && text >= '0001' // the receiver has no year 0
}

/** Norwegian time, whatever the phone is set to, with the date when it is more than 20 hours ago. */
const when = (clock: Intl.DateTimeFormat) => (at: number, age: number) =>
  (age > 20 * HOUR ? `${dateOf(at)} ` : '') + clock.format(at)
export const clockTime = when(minutes)
export const clockTimeWithSeconds = when(seconds)
