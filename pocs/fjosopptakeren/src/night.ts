import { inOrder, nameOf, stepName, type Lambing, type StepKind } from './lambing'
import { HOUR, inNorway } from './times'
import { NEAR, type Looked } from './silentTest'

/** The night «Natta» tells of: 22:00 to 06:00 in Norway (GLOSSARY.md). The one going on, or else the last one. */
export function nightOf(now: number): { from: number; to: number; isOver: boolean } {
  let from = Math.floor(now / HOUR) * HOUR // by the hour, so that a night when the clock is moved has its own length
  while (inNorway(from).hour !== 22) from -= HOUR
  let to = from + 7 * HOUR
  while (inNorway(to).hour !== 6) to += HOUR
  return { from, to, isOver: now >= to }
}

/** A silent note: what the camera saw while lamb alerts were off. `isRight`: what a person has answered. `isLogged`: its lamb is on a lambing. */
export type Note = { key: string; at: number; from?: number; lambs: number; picture: string; isRight?: boolean; isLogged: boolean }
/** One thing that happened. `to`: what opens the pictures of it. */
export type Happened = { at: number; from?: number; name: string; picture?: string } & (
  | { what: StepKind; lambing: number; step: number; of: string; by?: string; isSeen?: boolean }
  | { what: 'helped'; mark: number; by?: string }
  /** The app alerted about a lamb, and a person said that it was none. */
  | { what: 'wrong'; key: string }
)
/** `looked`: whether anybody looked for lambs in the night, missing when nobody can say. `blind`: when nobody could. */
export type Night = { now: number; notes: Note[]; happened: Happened[]; alerts: number; looked?: boolean; blind: { from: number; to?: number }[] }

export type Seen = { key: string; at: number; from?: number; lambs: number; picture: string; told: boolean; answer?: boolean; isUndone: boolean }
export type Helped = { id: number; at: number; by?: string }

/** An unanswered note stands this long, so that one from a day nobody looked at «Natta» is answered too. */
const ASKED_FOR = 7 * 24 * HOUR

/** What «Natta» tells, newest first: all since the night began, also by day. `marked`: the times of the lambs people have marked. One from before the night that is near such a lamb is not asked about, since it counts as that. */
export function toNight(lambings: Lambing[], seen: Seen[], helped: Helped[], marked: number[], alerts: number, looked: Looked | null, now: number): Night {
  const { from, to } = nightOf(now), end = Math.min(to, now)
  const steps = lambings.flatMap((lambing) => {
    const all = inOrder(lambing.steps)
    return all.map((step, i) => ({ step, name: stepName(all, i), of: nameOf(lambing) }))
  })
  const isLogged = (key: string) => steps.some(({ step }) => step.sighting === key)
  return {
    now, alerts,
    notes: seen.filter(({ told, at, answer }) => !told && (at >= from || (answer === undefined && at > now - ASKED_FOR && !marked.some((one) => Math.abs(one - at) <= NEAR)))).sort((a, b) => b.at - a.at)
      .map(({ key, at, from, lambs, picture, answer }) => ({ key, at, from, lambs, picture, isRight: answer, isLogged: isLogged(key) })),
    happened: [
      ...steps.filter(({ step }) => step.at >= from).map(({ step, name, of }): Happened => ({ what: step.kind, at: step.at, from: step.from, name, picture: step.picture, lambing: step.lambing, step: step.id, of, by: step.by, isSeen: step.camera })),
      ...helped.filter(({ at }) => at >= from).map(({ id, at, by }): Happened => ({ what: 'helped', at, name: 'Måtte hjelpe', mark: id, by })),
      ...seen.filter(({ told, isUndone, at }) => told && isUndone && at >= from).map(({ key, at, picture }): Happened => ({ what: 'wrong', at, name: 'Tatt tilbake', picture, key })),
    ].sort((a, b) => b.at - a.at),
    looked: looked ? looked.since !== undefined && looked.since < end && !looked.blind.some(({ from: a, to: b = Infinity }) => a <= from && b >= end) : undefined,
    blind: looked ? looked.blind.filter(({ from: a, to: b = now }) => b > from && a < end && b - a >= HOUR / 6) : [],
  }
}
