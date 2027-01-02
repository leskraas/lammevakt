import { HOUR, inNorway, MINUTE } from './times'

// «Lam den fant» (#201, «The silent test»): what the app found set against what people marked and answered, before lamb alerts are turned on.

/** The bar of #188: nine lambs in ten, and at most one false alarm a night. */
const FOUND = 0.9, FALSE_A_NIGHT = 1
/** With fewer the numbers show, and nothing is called passed. */
export const ENOUGH = { lambs: 10, nights: 7 }
/** A find this near a mark is the same lamb. */
export const NEAR = HOUR
/** A night counts when it was looked at for this long of its eight hours. */
const LOOKED_AT = 6 * HOUR

/** What the camera saw: `lambs` new ones at once. `isRight`: what a person has said of it, or nothing. */
export type Seen = { at: number; lambs: number; isRight?: boolean }
/** When it was looked at, from the receiver. `since`: the first time something could be judged. `blind`: each time nothing could be since, and `to` is missing while it goes on. */
export type Looked = { since?: number; blind: { from: number; to?: number }[] }
export type SilentTest = {
  found: number
  lambs: number
  /** For each night, on average. Missing before the first night that counts. */
  falseANight?: number
  nights: number
  /** How long it could not look, in ms. That time is left out. */
  blindFor: number
  isEnough: boolean
  isPassed: boolean
}

/** Whether somebody looked at this moment. */
export const wasLooking = ({ since, blind }: Looked, at: number) => since !== undefined && at >= since - MINUTE && !blind.some(({ from, to = Infinity }) => at > from && at < to)

/** When each night since then began and ended, 22:00 to 06:00 in Norway, for those that are over. */
function nightsOver(since: number, now: number) {
  const nights: { from: number; to: number }[] = []
  let from: number | undefined
  for (let at = Math.ceil(since / HOUR) * HOUR - 24 * HOUR; at <= now; at += HOUR) { // by the hour, so that a night when the clock is moved has its own length
    const { hour } = inNorway(at)
    if (hour === 22) from = at
    if (hour === 6 && from !== undefined) nights.push({ from, to: at }), (from = undefined)
  }
  return nights
}

export function silentTest(seen: Seen[], marks: number[], looked: Looked, now: number): SilentTest {
  const { since, blind } = looked
  const overlap = (from: number, to: number) => blind.reduce((sum, one) => sum + Math.max(0, Math.min(one.to ?? now, to) - Math.max(one.from, from)), 0)
  const toFind = marks.filter((at) => wasLooking(looked, at)).sort((a, b) => a - b)
  const left = new Set(toFind.keys())
  /** The nearest mark that no other find is. */
  const takeNearest = (at: number) => {
    const [nearest] = [...left].filter((i) => Math.abs(toFind[i] - at) <= NEAR).sort((a, b) => Math.abs(toFind[a] - at) - Math.abs(toFind[b] - at))
    return nearest !== undefined && left.delete(nearest)
  }
  let found = 0, unmarked = 0
  const wrong: number[] = []
  for (const { at, lambs, isRight } of [...seen].sort((a, b) => a.at - b.at)) {
    if (isRight === false) { wrong.push(at); continue }
    for (let i = 0; i < lambs; i++) {
      if (takeNearest(at)) found++
      else if (isRight) found++, unmarked++ // a lamb nobody marked, until the app asked
      else if (i === 0 && now - at > NEAR) wrong.push(at) // somebody may still mark it
    }
  }
  const nights = since === undefined ? [] : nightsOver(since, now).filter(({ from, to }) => to - from - overlap(from, to) - Math.max(0, Math.min(since, to) - from) >= LOOKED_AT)
  const falseAlarms = wrong.filter((at) => nights.some(({ from, to }) => at >= from && at < to)).length
  const lambs = toFind.length + unmarked, falseANight = nights.length ? falseAlarms / nights.length : undefined
  const isEnough = lambs >= ENOUGH.lambs && nights.length >= ENOUGH.nights
  return { found, lambs, falseANight, nights: nights.length, blindFor: overlap(-Infinity, now), isEnough, isPassed: isEnough && found >= FOUND * lambs && falseANight! <= FALSE_A_NIGHT }
}

/** «0,4», with at most one decimal. Rounded up, so that it never looks better than it is. */
export const perNight = (rate: number) => (Math.ceil(rate * 10 - 1e-9) / 10).toLocaleString('nb-NO')
