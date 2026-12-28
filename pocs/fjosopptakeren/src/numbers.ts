import { HOUR, inNorway } from './times'

/** The time between two pictures in a row, or from the last one until now. */
export type Gap = { from: number; to: number; goingOn: boolean }
export type Day = {
  start: number
  isToday: boolean
  /** How many pictures came. Null for a day before the first one ever. */
  count: number | null
  /** The longest time without a picture that touched the day, whole, also when it began or ended in another. */
  gap: Gap | null
}
export type Numbers = { now: number; days: Day[] }

const length = (gap: Gap) => gap.to - gap.from

/** The numbers for today and the six days before it, newest first. `times` is when each picture came, in order, from the last one before those days. */
export function numbers(times: number[], first: number, now: number): Numbers {
  const today = inNorway(now)
  /** Midnight in Norway, `back` days ago. The clock is one or two hours ahead of UTC. */
  const midnight = (back: number) => {
    const shown = Date.UTC(today.year, today.month, today.day - back)
    return inNorway(shown - 2 * HOUR).hour === 0 ? shown - 2 * HOUR : shown - HOUR
  }
  const gaps = times.map((at, i): Gap => ({ from: at, to: times[i + 1] ?? Math.max(now, at), goingOn: i === times.length - 1 }))

  const days = [0, 1, 2, 3, 4, 5, 6].map((back): Day => {
    const [start, end] = [midnight(back), midnight(back - 1)]
    if (first >= end) return { start, isToday: back === 0, count: null, gap: null }
    const mine = gaps.filter(({ from, to }) => from < end && (from >= start || to > start))
    return {
      start, isToday: back === 0,
      count: times.filter((at) => at >= start && at < end).length,
      gap: mine.reduce<Gap | null>((a, b) => (a && length(a) > length(b) ? a : b), null), // the newest of two that are equal
    }
  })
  return { now, days }
}
