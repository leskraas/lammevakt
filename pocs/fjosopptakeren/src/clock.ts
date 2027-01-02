import { duration, MINUTE, timeOf } from './times'

/** A step that was logged on a lambing. One the camera saw came between two pictures: `from` is the first of them, `at` the last. */
export type Step = { kind: keyof typeof CLOCKS; at: number; from?: number }

// From pocs/fodselsuret/src/clock.ts. New here: an uncertain time, and this look's words.
/** The Nortura limits, in minutes, by the step they are counted from. The limit line is full at `full`. */
const CLOCKS = {
  started: { limit: 120, full: 180, limitName: '2 timer', limitText: 'Grense 2–3 timer', came: 'Siden' },
  water_bag: { limit: 30, full: 45, limitName: '30 min', limitText: 'Grense 30 min', came: 'Logget' },
  lamb: { limit: 60, full: 90, limitName: '1 time', limitText: 'Grense 1 time mellom lam', came: 'Kom' },
}

/** Which clock runs, and since when. The step logged last decides, whatever its time says. */
function runningClock(steps: Step[]) {
  const last = steps[steps.length - 1]
  return { ...CLOCKS[last.kind], ...last }
}

const minuteOf = (at: number) => Math.floor(at / MINUTE)

/** «03:13–03:14» for what came between two pictures, else «03:14». */
const spanOf = ({ from, at }: Step) => (from !== undefined && minuteOf(from) !== minuteOf(at) ? `${timeOf(from)}–${timeOf(at)}` : timeOf(at))

/** The time nearest `own` when the clock in the barn shows `clock`, such as 23:55. None for an empty field, or an hour the summer time skips. */
export function nearestTime(own: number, clock: string) {
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3))
  const from = minuteOf(own) * MINUTE
  const shift = minutes(clock) - minutes(timeOf(own))
  return [-1440, 0, 1440]
    .flatMap((day) => [-60, 0, 60].map((hour) => from + (shift + day + hour) * MINUTE)) // an hour off when the summer time begins or ends between them
    .filter((at) => timeOf(at) === clock && Math.abs(at - from) <= 13 * 60 * MINUTE) // never the day before or after instead
    .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0] as number | undefined
}

/** Whole minutes as they are said: «45 min», «1 t 50 min». */
export const long = (minutes: number) => duration(Math.max(1, minutes) * MINUTE).flat().join(' ').replace(/^1 min$/, `${minutes} min`)

/** What the running clock shows. Whole minutes, so the words, the number and the colour turn together. The latest time a lamb can have come decides, so amber means only that a limit is passed. */
export function reading(steps: Step[], now: number) {
  const clock = runningClock(steps)
  const { at, from = at, limit, full, limitName, limitText } = clock
  const gone = Math.max(0, minuteOf(now) - minuteOf(at))
  const past = gone >= limit, atMost = Math.max(0, minuteOf(now) - minuteOf(from))
  const isStraining = clock.kind === 'started' // how long it has gone on, since the limit is two hours to three
  const minutes = isStraining ? gone : Math.abs(limit - gone)
  return {
    past,
    minutes,
    /** From an hour on it is said in hours. */
    hours: isStraining,
    /** «7 min», and for straining «1 t 50 min». */
    long: isStraining ? long(minutes) : `${minutes} min`,
    words: isStraining ? 'med pressveer' : `${past ? 'over' : 'igjen til'} ${limitName}`,
    /** What may have gone already, when the two pictures are more than 5 minutes apart. */
    may: past ? undefined
      : atMost >= limit ? `Kan ha gått ${limitName} allerede. Ingen bilder imellom.`
      : atMost - gone > 5 ? `Kan ha gått ${long(atMost)} allerede. Ingen bilder imellom.`
      : undefined,
    /** Shares of the limit line: gone for certain, gone at the most, and past the limit. */
    gone: Math.min(1, gone / limit),
    maybe: Math.min(1, atMost / limit),
    over: Math.min(1, Math.max(0, (gone - limit) / (full - limit))),
    limitText,
    came: `${clock.kind === 'lamb' && clock.from === undefined ? 'Født' : clock.came} ${spanOf(clock)}`,
  }
}
export type Reading = ReturnType<typeof reading>
