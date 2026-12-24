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
  return { ...CLOCKS[kind], kind, since: at, limitAt: at + CLOCKS[kind].limit * 60_000 }
}

const DAY_LIMIT = 20 * 60 // minutes: older than this, a time needs its date

/** What the running clock shows. Whole minutes, so the words, the number and the colour turn together. */
export function reading(steps: Step[], now: number) {
  const { since, limit, full, limitName, limitText, fact } = runningClock(steps)
  const gone = Math.max(0, Math.floor((now - since) / 60_000))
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
export const minutesBetween = (from: number, to: number) => Math.floor(to / 60_000) - Math.floor(from / 60_000)
/** «5. april, 11:31–14:34», and the last date too when it is so long that the times alone would mislead. */
export const span = (from: number, to: number) => `${date.format(from)}, ${time.format(from)}–${to - from > DAY_LIMIT * 60_000 ? `${date.format(to)} ` : ''}${time.format(to)}`
export const startTime = (at: number, now: number) =>
  now - at > DAY_LIMIT * 60_000 ? `${date.format(at)} ${time.format(at)}` : time.format(at)
