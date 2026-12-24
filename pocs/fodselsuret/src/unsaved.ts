import type { LastStep, Reason } from './actions.server'
import type { Ended, Lambing } from './db.server'
import { store } from './store'

export type StepTap = 'water_bag' | 'lamb' | 'finish'
/** A tap with its own key and time, so sending it again is the same change. `refused` is why it can never be saved. */
export type Tap = { key: string; at: number; refused?: Reason } & ({ kind: 'start'; name: string } | { kind: StepTap; id: number })

export const TAP_NAMES = { start: 'Fødsel i gang', water_bag: 'Vannblære', lamb: 'Lam født', finish: 'Ferdig' }
export const STEP_NAMES = { started: TAP_NAMES.start, water_bag: TAP_NAMES.water_bag, lamb: TAP_NAMES.lamb, finished: TAP_NAMES.finish }

/** Every lambing as it was last listed, with its end when it is finished. Like the taps, it outlives the list. */
export const seen = new Map<number, Lambing & { finishedAt?: number }>()

/** The taps on their way to the server, which may still be saved. Not shown as unsaved, unless their lambing goes meanwhile. */
export const sending = new Set<Tap>()

/** The taps the server has not saved. Here and not in the list, so they outlive it; a reload loses them. */
const taps = store<Tap[]>([])

export const unsavedTaps = taps.get
export const useUnsavedTaps = taps.use
export const keep = (more: Tap[]) => taps.set([...taps.get().filter(({ key }) => !more.some((tap) => tap.key === key)), ...more])
export const drop = (gone: Tap[]) => taps.set(taps.get().filter(({ key }) => !gone.some((tap) => tap.key === key)))

/** A lambing with every step, also its «Ferdig». */
export type Known = Pick<Lambing, 'id' | 'key' | 'name'> & { steps: (LastStep & { key?: string })[] }
export const allSteps = ({ steps, end }: Ended) => [...steps, end]
/** Every lambing in a list, ongoing and finished. One whose start is undone is in none. */
export const allIn = ({ lambings, ended }: { lambings: Lambing[]; ended: Ended[] }): Known[] => [...lambings, ...ended.map((one) => ({ ...one, steps: allSteps(one) }))]

/**
 * What the tap became in the server's list, or nothing. A water bag another phone logged counts too, but a lamb is
 * another lamb. Never a «Ferdig»: only the server knows whether the one that stands is this one.
 */
export function savedStep(tap: Tap, lambings: Known[]) {
  if (tap.kind === 'start') return lambings.find(({ key }) => key === tap.key)?.steps[0]
  return lambings.find(({ id }) => id === tap.id)?.steps.find(({ kind, key }) => (tap.kind === 'lamb' ? key === tap.key : kind === tap.kind))
}

/** A lambing's unsaved steps in the order they are sent: «Ferdig» last, since nothing can be logged after it. */
export const stepsOf = (id: number, all: Tap[]) =>
  all.filter((tap) => tap.kind !== 'start' && tap.id === id).sort((a, b) => Number(a.kind === 'finish') - Number(b.kind === 'finish') || a.at - b.at)
