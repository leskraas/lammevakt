/** The Nortura limit for straining without the water bag is 2–3 hours. The clock counts from 2. */
const LIMIT = 120
const LIMIT_END = 180

const DAY_LIMIT = 20 * 60 // minutes: older than this, a start time needs its date

/** What a straining clock shows. Whole minutes, so the words, the number and the colour turn together. */
export function straining(startedAt: number, now: number) {
  const gone = Math.max(0, Math.floor((now - startedAt) / 60_000))
  return {
    gone,
    past: gone >= LIMIT,
    toLimit: Math.abs(LIMIT - gone),
    toLimitShare: Math.min(1, gone / LIMIT),
    pastShare: Math.min(1, Math.max(0, (gone - LIMIT) / (LIMIT_END - LIMIT))),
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
export const startTime = (at: number, now: number) =>
  now - at > DAY_LIMIT * 60_000 ? `${date.format(at)} ${time.format(at)}` : time.format(at)
