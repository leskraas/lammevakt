import { MINUTE, timeOf } from './times'

/** A step that was logged on a lambing. One the camera saw came between two pictures: `from` is the first of them, `at` the last. */
export type Step = { kind: keyof typeof CLOCKS; at: number; from?: number }

// Copied from pocs/fodselsuret/src/clock.ts, which moves in here with #202. New here: an uncertain time, and this look's words.
/** The Nortura limits, in minutes, by the step they are counted from. The limit line is full at `full`. */
const CLOCKS = {
  started: { limit: 120, full: 180, limitName: '2 timer', limitText: 'Grense 2–3 timer', came: 'Siden' },
  water_bag: { limit: 30, full: 45, limitName: '30 min', limitText: 'Grense 30 min', came: 'Logget' },
  lamb: { limit: 60, full: 90, limitName: '1 time', limitText: 'Grense 1 time mellom lam', came: 'Kom' },
}

/** Which clock runs, and since when. The step logged last decides, whatever its time says. */
export function runningClock(steps: Step[]) {
  const last = steps[steps.length - 1]
  return { ...CLOCKS[last.kind], ...last }
}

const minuteOf = (at: number) => Math.floor(at / MINUTE)

/** «03:13–03:14» for what came between two pictures, else «03:14». */
export const spanOf = ({ from, at }: Step) => (from !== undefined && minuteOf(from) !== minuteOf(at) ? `${timeOf(from)}–${timeOf(at)}` : timeOf(at))

/** What the running clock shows. Whole minutes, so the words, the number and the colour turn together. The latest time a lamb can have come decides, so amber means only that a limit is passed. */
export function reading(steps: Step[], now: number) {
  const clock = runningClock(steps)
  const { at, from = at, limit, full, limitName, limitText } = clock
  const gone = Math.max(0, minuteOf(now) - minuteOf(at))
  const past = gone >= limit
  return {
    past,
    minutes: Math.abs(limit - gone),
    words: `${past ? 'over' : 'igjen til'} ${limitName}`,
    /** Shares of the limit line: gone for certain, gone at the most, and past the limit. */
    gone: Math.min(1, gone / limit),
    maybe: Math.min(1, Math.max(0, minuteOf(now) - minuteOf(from)) / limit),
    over: Math.min(1, Math.max(0, (gone - limit) / (full - limit))),
    limitText,
    came: `${clock.kind === 'lamb' && clock.from === undefined ? 'Født' : clock.came} ${spanOf(clock)}`,
  }
}
export type Reading = ReturnType<typeof reading>
