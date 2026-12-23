import { useSyncExternalStore } from 'react'
import type { LastStep } from './actions.server'
import type { Lambing } from './db.server'

/**
 * Why a step can never be saved: the last step of its lambing, which may be gone from the list. Gone means finished,
 * and `at` is missing until an answer says when.
 */
export type Refusal = { last: LastStep | { kind: 'finished'; at?: number }; lambing: Lambing }
export type StepTap = 'water_bag' | 'lamb' | 'finish'
/** A tap with its own key and time, so sending it again is the same change. */
export type Tap = { key: string; at: number; refused?: Refusal } & ({ kind: 'start'; name: string } | { kind: StepTap; id: number })

export const TAP_NAMES = { start: 'Fødsel i gang', water_bag: 'Vannblære', lamb: 'Lam født', finish: 'Ferdig' }
export const STEP_NAMES = { started: TAP_NAMES.start, water_bag: TAP_NAMES.water_bag, lamb: TAP_NAMES.lamb }

/** The taps the server has not saved. Here and not in the list, so they outlive it; a reload loses them. */
let taps: Tap[] = []
const listeners = new Set<() => void>()
function set(next: Tap[]) {
  taps = next
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const unsavedTaps = () => taps
export const useUnsavedTaps = () => useSyncExternalStore(subscribe, unsavedTaps, unsavedTaps)
export const keep = (more: Tap[]) => set([...taps.filter(({ key }) => !more.some((tap) => tap.key === key)), ...more])
export const drop = (gone: Tap[]) => set(taps.filter(({ key }) => !gone.some((tap) => tap.key === key)))

/** Whether the server's list lacks what the tap would change. A water bag another phone logged is there too, but a lamb is another lamb. */
export function isMissing(tap: Tap, lambings: Pick<Lambing, 'id' | 'key' | 'steps'>[]) {
  if (tap.kind === 'start') return !lambings.some(({ key }) => key === tap.key)
  const lambing = lambings.find(({ id }) => id === tap.id)
  return !!lambing && !lambing.steps.some(({ kind, key }) => (tap.kind === 'lamb' ? key === tap.key : kind === tap.kind))
}

/** A lambing's unsaved steps in the order they are sent: «Ferdig» last, since nothing can be logged after it. */
export const stepsOf = (id: number, all: Tap[]) =>
  all.filter((tap) => tap.kind !== 'start' && tap.id === id).sort((a, b) => Number(a.kind === 'finish') - Number(b.kind === 'finish') || a.at - b.at)
