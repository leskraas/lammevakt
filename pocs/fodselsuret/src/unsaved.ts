import type { LastStep, Reason } from './actions.server'
import { allowedTimes, isAllowed, sameMinute } from './clock'
import type { Ended, Lambing } from './db.server'
import { store } from './store'

export type StepTap = 'water_bag' | 'lamb' | 'finish'
/** A tap with its own key and time, so sending it again is the same change. `refused` is why it can never be saved. */
export type Tap = { key: string; at: number; refused?: Reason } & ({ kind: 'start'; name: string } | { kind: StepTap; id: number } | NewTime)
/** A new time, `at`, for a step that is there. Its key names the step, so a later one takes its place. `stepName` is what the page calls it. */
type NewTime = { kind: 'time'; id: number; step: number; stepName: string }
export type TimeTap = Extract<Tap, NewTime>

export const TAP_NAMES = { start: 'Fødsel i gang', water_bag: 'Vannblære', lamb: 'Lam født', finish: 'Ferdig' }
export const STEP_NAMES = { started: TAP_NAMES.start, water_bag: TAP_NAMES.water_bag, lamb: TAP_NAMES.lamb, finished: TAP_NAMES.finish }

export const nameOf = (tap: Tap) => (tap.kind === 'time' ? tap.stepName : TAP_NAMES[tap.kind])
/** What a lambing's page calls one of its steps: the lambs have numbers. */
export const stepName = <One extends { kind: LastStep['kind'] }>(steps: One[], step: One) =>
  step.kind === 'lamb' ? `${STEP_NAMES.lamb}, lam ${steps.filter(({ kind }) => kind === 'lamb').indexOf(step) + 1}` : STEP_NAMES[step.kind]
/** Whether the tap adds something that «Angre» takes back. A new time only changes a step that is there. */
export const logsStep = (tap: Tap) => tap.kind !== 'time'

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
  const steps = lambings.find(({ id }) => id === tap.id)?.steps
  if (tap.kind === 'time') return steps?.find(({ id, at }) => id === tap.step && sameMinute(at, tap.at))
  return steps?.find(({ kind, key }) => (tap.kind === 'lamb' ? key === tap.key : kind === tap.kind))
}

/** Whether a new time that is not saved can be tried again, by the steps as they are now. */
export function canRetry(tap: TimeTap, steps: Lambing['steps'], now: number) {
  const step = steps.find(({ id }) => id === tap.step)
  return !!step && isAllowed(tap.at, allowedTimes(steps, step, now))
}

/**
 * Why a refused step still can't be saved, by the lambing's steps as they are now. Nothing when it can be tried again: the step it
 * was refused for is undone, or has a new time that this one is not before. A «Vannblære» is refused for the step, whatever its time.
 */
export function refusalNow(tap: Tap, steps: Lambing['steps']) {
  const reason = tap.refused && 'id' in tap.refused ? tap.refused : undefined
  const at = steps.find(({ id }) => id === reason?.id)?.at
  if (!reason || at === undefined) return undefined
  if (at === reason.at) return reason
  const isBefore = tap.at < at && !sameMinute(tap.at, at)
  return isBefore || (tap.kind === 'water_bag' && reason.kind !== 'started') ? { ...reason, at } : undefined
}

/** A lambing's unsaved steps in the order they are sent: «Ferdig» last, since nothing can be logged after it. */
export const stepsOf = (id: number, all: Tap[]) =>
  all.filter((tap) => tap.kind !== 'start' && tap.id === id).sort((a, b) => Number(a.kind === 'finish') - Number(b.kind === 'finish') || a.at - b.at)
