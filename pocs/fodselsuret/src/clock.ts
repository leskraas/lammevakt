export const MINUTE = 60_000

/** A step that was logged on a lambing, in the order they were logged. `key` is the phone's, on a water bag and a lamb: a start and a `SEED` step have none. */
export type Step = { kind: keyof typeof CLOCKS; at: number; key?: string }

/** The Nortura limits, in minutes, by the step they are counted from. The limit line is full at `full`. */
const CLOCKS = {
  started: { limit: 120, full: 180, limitName: '2 timer', limitText: 'Grense 2–3 timer', fact: (gone: string) => `Pressveer i ${gone}` },
  water_bag: { limit: 30, full: 45, limitName: '30 min', limitText: 'Grense 30 min', fact: (gone: string) => `${gone} siden vannblære` },
  lamb: { limit: 60, full: 90, limitName: '1 time', limitText: 'Grense 1 time', fact: (gone: string) => `${gone} siden siste lam` },
}

/** Which clock runs, since when, and when its limit is reached. The step logged last decides, whatever its time says. */
export function runningClock(steps: Step[]) {
  const { kind, at } = steps[steps.length - 1]
  return { ...CLOCKS[kind], kind, since: at, limitAt: at + CLOCKS[kind].limit * MINUTE }
}

/** Times are compared by the whole minute, here and on the server. */
const minuteOf = (at: number) => Math.floor(at / MINUTE)
export const sameMinute = (one: number, other: number) => minuteOf(one) === minuteOf(other)

/** Where a step's time can be set. The first step has no `from`. */
type Range = { from?: number; to: number }

/** From the step logged before it to the one logged after it, or to now. `set_time` in `actions.server.ts` has the same rule, on the steps as they are when it saves. */
export function allowedTimes<One extends { at: number }>(steps: One[], step: One, now: number): Range {
  const i = steps.indexOf(step)
  return { from: steps[i - 1]?.at, to: Math.min(steps[i + 1]?.at ?? now, now) }
}
export const isAllowed = (at: number, { from = -Infinity, to }: Range) => minuteOf(from) <= minuteOf(at) && minuteOf(at) <= minuteOf(to)
export const rangeText = ({ from, to }: Range, now: number) => (from === undefined ? `senest ${startTime(to, now)}` : `mellom ${startTime(from, now)} og ${startTime(to, now)}`)

/** The time nearest `own` when the clock in the barn shows `clock`, such as 23:55. None for an empty field, or an hour the summer time skips. */
export function nearestTime(own: number, clock: string) {
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3))
  const from = minuteOf(own) * MINUTE
  const shift = minutes(clock) - minutes(clockTime(own))
  return [-1440, 0, 1440]
    .flatMap((day) => [-60, 0, 60].map((hour) => from + (shift + day + hour) * MINUTE)) // an hour off when the summer time begins or ends between them
    .filter((at) => clockTime(at) === clock && Math.abs(at - from) <= 13 * 60 * MINUTE) // never the day before or after instead
    .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0] as number | undefined
}

const DAY_LIMIT = 20 * 60 // minutes
/** Then a time needs its date. */
export const isLong = (from: number, to: number) => to - from > DAY_LIMIT * MINUTE

/** What the running clock shows. Whole minutes, so the words, the number and the colour turn together. */
export function reading(steps: Step[], now: number) {
  const { since, limit, full, limitName, limitText, fact } = runningClock(steps)
  const gone = Math.max(0, Math.floor((now - since) / MINUTE))
  return {
    past: gone >= limit,
    toLimit: Math.abs(limit - gone),
    toLimitShare: Math.min(1, gone / limit),
    pastShare: Math.min(1, Math.max(0, (gone - limit) / (full - limit))),
    limitName,
    limitText,
    fact: fact(duration(gone).flat().join(' ')),
  }
}

/** 130 → [[2, 't'], [10, 'min']]; 120 → [[2, 't']]; 0 → [[0, 'min']] */
export function duration(minutes: number): [number, string][] {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [...(hours ? [[hours, 't'] as [number, string]] : []), ...(rest || !hours ? [[rest, 'min'] as [number, string]] : [])]
}

const inOslo = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', ...options })
const time = inOslo({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const date = inOslo({ day: 'numeric', month: 'long' })

export const clockTime = (at: number) => time.format(at)
export const dateOf = (at: number) => date.format(at)
/** As the two times read on the clock, so the length never disagrees with them. */
export const minutesBetween = (from: number, to: number) => minuteOf(to) - minuteOf(from)
export const startTime = (at: number, now: number) =>
  isLong(at, now) ? `${date.format(at)} ${time.format(at)}` : time.format(at)
