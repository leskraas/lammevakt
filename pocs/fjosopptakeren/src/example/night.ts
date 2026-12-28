import type { Step } from '../clock'
import type { MarkKind } from '../parts'
import { clockTime, MINUTE } from '../times'

/** What can happen in the example's night. Everything is kept in the order it happened, so taking one back is leaving it out. */
export type Happened = { id: number } & (
  | { what: 'mark'; kind: MarkKind; at: number; by: string }
  /** The camera saw a new lamb: it came between two pictures. */
  | { what: 'seen'; from: number; at: number }
  | { what: 'taken' | 'given back'; at: number; by: string }
  | { what: 'named'; name: string }
  | { what: 'not a lamb' }
  | { what: 'finished'; at: number }
)

export type Mark = { id: number; kind: MarkKind; at: number; by: string }
export type Night = {
  marks: Mark[]
  /** The lambing under way. */
  lambing?: { name: string; named: boolean; steps: (Step & { by?: string })[]; taken?: { at: number; by: string }; givenBack?: string }
}

/** What is, and what happened: in. What is now: out. It knows no server, stores nothing and alerts nobody. */
export function next(night: Night, happened: Happened): Night {
  const { lambing } = night
  const change = (to: Partial<NonNullable<Night['lambing']>>) => (lambing ? { ...night, lambing: { ...lambing, ...to } } : night)
  switch (happened.what) {
    case 'mark': {
      const marks = [...night.marks, happened]
      if (happened.kind !== 'lamb' || !lambing) return { ...night, marks }
      return { marks, lambing: { ...lambing, steps: [...lambing.steps, { kind: 'lamb', at: happened.at, by: happened.by }] } }
    }
    case 'seen':
      return { marks: [...night.marks, { id: happened.id, kind: 'lamb', at: happened.at, by: 'Lammevakt' }], lambing: { name: `Lamming ${clockTime(happened.at, 0)}`, named: false, steps: [{ kind: 'lamb', from: happened.from, at: happened.at }] } }
    case 'taken':
      return change({ taken: happened, givenBack: undefined })
    case 'given back':
      return change({ taken: undefined, givenBack: happened.by })
    case 'named':
      return change({ name: happened.name, named: true })
    case 'not a lamb': {
      const steps = lambing?.steps.slice(0, -1) ?? []
      return { marks: night.marks.filter((mark) => mark.by !== 'Lammevakt'), lambing: lambing && steps.length ? { ...lambing, steps } : undefined }
    }
    case 'finished':
      return { ...night, lambing: undefined }
  }
}

// The night the owner's sketch shows: 6 to 7 April 2027.
const at = (clock: string) => Date.parse(`2027-04-${clock}+02:00`)
export const EVENING = at('06T22:08:00')
export const LAMB_FROM = at('07T03:13:10')
export const LAMB_AT = at('07T03:14:10')
export const ALERT_AT = at('07T03:15:00')
/** The farmer has found the phone. */
export const AWAKE_AT = at('07T03:16:00')

const PICTURE_EVERY = 15_000
/** How old the newest picture is. The first one was 4 seconds old when the example began. */
export const ageAt = (now: number) => (((now - EVENING + 4_000) % PICTURE_EVERY) + PICTURE_EVERY) % PICTURE_EVERY
/** She turns now and then. */
export const isTurned = (now: number) => Math.floor((now - EVENING) / (4 * MINUTE)) % 3 === 1
