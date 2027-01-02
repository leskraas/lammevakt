import type { Born } from './lambing'
import { HOUR, inNorway } from './times'

/** A lamb the camera found. `told`: it was alerted about. `isWrong`: a person took it back. */
export type Found = { at: number; told: boolean; isWrong: boolean }
/** `year` is the one shown. `days`: every day from the first lamb to the last, also those without any. */
export type Season = { now: number; year: number; lambings: number; alerted: number; unseen: number; falseAlerts: number; days: { at: number; lambs: number }[] }

export const yearOf = (at: number) => inNorway(at).year
/** The season of the newest lambing, or this year's before there is any. Lambs come in spring, so a year is one season. */
export const seasonOf = (born: Born[], now: number) => (born.length ? yearOf(born[0].steps[0].at) : yearOf(now))
export const ofSeason = (born: Born[], year: number) => born.filter(({ steps }) => yearOf(steps[0].at) === year)

/** A find this near a lamb is that lamb: the hour of the silent test (#201). */
const NEAR = HOUR
/** The chart holds six weeks, which is a whole season (GLOSSARY.md). */
const LONGEST = 42

/** The numbers of a season, from nothing but what is stored. `alerted`: the lambings with an alert about a lamb. */
// Debt: a lamb born while nobody could look counts as not seen. The times nobody looked come with the silent test.
export function toSeason(born: Born[], found: Found[], alerted: number[], now: number): Season {
  const year = seasonOf(born, now), mine = ofSeason(born, year)
  const right = found.filter(({ isWrong }) => !isWrong)
  const lambs = mine.flatMap(({ steps }) => steps.filter(({ kind }) => kind === 'lamb'))
  const dayOf = (at: number) => { const { year, month, day } = inNorway(at); return Date.UTC(year, month, day, 12) }
  const on = lambs.map(({ at }) => dayOf(at)), last = Math.max(...on), first = Math.max(Math.min(...on), last - (LONGEST - 1) * 24 * HOUR)
  return {
    now, year, lambings: mine.length,
    alerted: mine.filter(({ id }) => alerted.includes(id)).length,
    unseen: mine.filter(({ steps }) => steps.some(({ kind }) => kind === 'lamb') && !steps.some((step) => step.kind === 'lamb' && (step.camera || right.some(({ at }) => Math.abs(at - step.at) <= NEAR)))).length,
    falseAlerts: found.filter(({ at, told, isWrong }) => told && isWrong && yearOf(at) === year).length,
    days: on.length ? Array.from({ length: (last - first) / (24 * HOUR) + 1 }, (_, i) => first + i * 24 * HOUR).map((at) => ({ at, lambs: on.filter((day) => day === at).length })) : [],
  }
}
