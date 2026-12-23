import { HOUR } from './times'

/** `bytes` is null for the last picture from before the days, of which only the time counts. */
type Stored = { at: number; bytes: number | null }
/** The time between two pictures in a row, or from the last one until now. */
export type Gap = { from: number; to: number; goingOn: boolean }
/** `startedAt` is when the first picture ever came, on the day and in the night it did. */
export type Day = {
  start: number
  isToday: boolean
  startedAt: number | null
  beforeFirst: boolean
  /** Today, before its first picture: the time since the last one. */
  silence: Gap | null
  /** Null on a day without pictures. */
  measured: {
    perHour: number | null // null with less than an hour measured
    between: number | null // null with one picture
    size: number; bytes: number
    gap: Gap // whole, also when it began the day before
  } | null
}
export type Night = {
  morning: number
  is: 'today' | 'tomorrow' | null
  startedAt: number | null
  goingOn: boolean
  gap: Gap // only what lies between 22 and 06
  wholeNight: boolean
}
export type Numbers = { now: number; days: Day[]; nights: Night[]; worst: Night | null }

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric' })
function inNorway(at: number) {
  const parts = Object.fromEntries(clock.formatToParts(at).map(({ type, value }) => [type, Number(value)]))
  return { year: parts.year, month: parts.month - 1, day: parts.day, hour: parts.hour }
}

const length = (gap: Gap) => gap.to - gap.from
/** The largest, and the newest of two that are equal. */
const largest = (gaps: Gap[]) => gaps.reduce((a, b) => (length(b) >= length(a) ? b : a))

/** The numbers for today and the six days before it, newest first. `pictures` is in order and holds the last one from before those days. */
export function numbers(pictures: Stored[], first: number, now: number): Numbers {
  const today = inNorway(now)
  /** The moment the clock in Norway shows this whole hour, `back` days ago. The clock is one or two hours ahead of UTC. */
  const hourOf = (back: number, hour: number) => {
    const shown = Date.UTC(today.year, today.month, today.day - back, hour)
    return inNorway(shown - 2 * HOUR).hour === hour ? shown - 2 * HOUR : shown - HOUR
  }
  const gaps = pictures.map(({ at }, i): Gap => ({ from: at, to: pictures[i + 1]?.at ?? Math.max(now, at), goingOn: !pictures[i + 1] }))
  const sevenDays = [0, 1, 2, 3, 4, 5, 6]

  const days = sevenDays.map((back): Day => {
    const [start, end] = [hourOf(back, 0), hourOf(back - 1, 0)]
    const mine = pictures.filter(({ at }) => at >= start && at < end)
    const isToday = back === 0
    const day = { start, isToday, startedAt: first > start && first < end ? first : null, beforeFirst: first >= end, silence: null, measured: null }
    if (!mine.length) return { ...day, silence: isToday ? gaps[gaps.length - 1] : null }
    const bytes = mine.reduce((sum, picture) => sum + picture.bytes!, 0)
    const hours = (Math.min(end, now) - Math.max(start, first)) / HOUR
    return {
      ...day,
      measured: {
        perHour: hours >= 1 ? mine.length / hours : null,
        between: mine.length > 1 ? (mine[mine.length - 1].at - mine[0].at) / (mine.length - 1) : null,
        size: bytes / mine.length, bytes,
        gap: largest(gaps.filter(({ from, to }) => from < end && (from >= start || to > start))),
      },
    }
  })

  const nights = sevenDays.flatMap((i): Night[] => {
    const back = today.hour >= 22 ? i - 1 : i // from 22 the night to tomorrow has begun
    const [start, end] = [hourOf(back + 1, 22), hourOf(back, 6)]
    const until = Math.min(end, now)
    const inside = gaps
      .filter(({ from, to }) => from < until && to > start)
      .map((gap) => ({ from: Math.max(gap.from, start), to: Math.min(gap.to, until), goingOn: gap.goingOn && now < end }))
    if (!inside.length) return []
    const gap = largest(inside)
    const is = back === 0 ? 'today' : back < 0 ? 'tomorrow' : null
    return [{ morning: hourOf(back, 0), is, startedAt: first > start ? first : null, goingOn: now < end, gap, wholeNight: gap.from === start && gap.to === end }]
  })
  const worst = nights.reduce<Night | null>((a, b) => (a && length(a.gap) >= length(b.gap) ? a : b), null)
  return { now, days, nights, worst }
}
