import { HOUR, inNorway } from './times'

/** `bytes` is null for the last picture from before the days, of which only the time counts. */
type Stored = { at: number; bytes: number | null }
/** The time between two pictures in a row, or from the last one until now. */
export type Gap = { from: number; to: number; goingOn: boolean }
export type Day = {
  start: number
  isToday: boolean
  /** The day was over before the camera's first picture ever came. */
  beforeFirst: boolean
  pictures: number
  /** The largest gap, whole, also when it began the day before. Null without pictures, but not today: then it is the time since the last one. */
  gap: Gap | null
}

/** The largest, and the newest of two that are equal. */
const largest = (gaps: Gap[]) => gaps.reduce((a, b) => (b.to - b.from >= a.to - a.from ? b : a))

/** The numbers for today and the six days before it, newest first. `pictures` is in order and holds the last one from before those days. */
export function numbers(pictures: Stored[], first: number, now: number): Day[] {
  const today = inNorway(now)
  /** The moment the clock in Norway shows midnight, `back` days ago. The clock is one or two hours ahead of UTC. */
  const midnight = (back: number) => {
    const shown = Date.UTC(today.year, today.month, today.day - back)
    return inNorway(shown - 2 * HOUR).hour === 0 ? shown - 2 * HOUR : shown - HOUR
  }
  const gaps = pictures.map(({ at }, i): Gap => ({ from: at, to: pictures[i + 1]?.at ?? Math.max(now, at), goingOn: !pictures[i + 1] }))

  return [0, 1, 2, 3, 4, 5, 6].map((back): Day => {
    const [start, end] = [midnight(back), midnight(back - 1)]
    const count = pictures.filter(({ at }) => at >= start && at < end).length
    const isToday = back === 0
    const day = { start, isToday, beforeFirst: first >= end, pictures: count }
    if (!count) return { ...day, gap: isToday ? gaps[gaps.length - 1] : null }
    return { ...day, gap: largest(gaps.filter(({ from, to }) => from < end && (from >= start || to > start))) }
  })
}
