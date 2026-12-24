import { Fragment, type ReactNode, useId } from 'react'
import type { LastStep, Reason } from './actions.server'
import { startTime } from './clock'
import { CHECK, Icon } from './Icon'
import { store } from './store'
import { type Known, STEP_NAMES } from './unsaved'

/** The steps of one lambing that were saved together. Only the last one can be taken back. */
export type Undo = {
  id: number
  name: string
  steps: LastStep[]
  /** Why the last one is not taken back: the server has not answered, or it never can be. */
  failed?: 'unanswered' | Reason
}

export const isRefused = ({ failed }: Undo) => !!failed && failed !== 'unanswered'

/** The bar, after those the server refused, which stay until the farmer discards them. */
const undos = store<Undo[]>([])
export const allUndos = undos.get
export const useUndos = undos.use
export const openUndo = () => undos.get().find((undo) => !isRefused(undo))
/** What a lambing's page can take back: the undo that failed, else the last step, which is the bar's when the bar has it. */
export function undoOf({ id, name, steps }: { id: number; name: string; steps: LastStep[] }, all: Undo[]): Undo {
  const own = all.filter((undo) => undo.id === id)
  const last = steps.at(-1)!
  return own.find(({ failed }) => failed) ?? own.find((undo) => undo.steps.at(-1)!.id === last.id) ?? { id, name, steps: [last] }
}
export const discardUndo = (gone: Undo) => undos.set(undos.get().filter((undo) => undo !== gone))
/** Puts this in the bar's place, or nothing. */
const setBar = (bar?: Undo) => undos.set([...undos.get().filter(isRefused), ...(bar ? [bar] : [])])
export const clearBar = () => setBar()

/** After a step is saved. The ones saved by the same tap share the bar. */
export function offerUndo({ id, name }: { id: number; name: string }, step: LastStep) {
  const open = openUndo()
  const before = open?.id === id ? open.steps.filter((one) => one.id !== step.id) : []
  setBar({ id, name, steps: [...before, step] })
}

/** For a step that was found to be saved without a new tap: another lambing's bar keeps its place. */
export function offerLateUndo(lambing: { id: number; name: string }, step: LastStep) {
  if ((openUndo()?.id ?? lambing.id) === lambing.id) offerUndo(lambing, step)
}

/** How it went to take back the last step. */
export function settleUndo(undo: Undo, result: 'undone' | 'unanswered' | Reason) {
  if (result === 'undone') setBar(undo.steps.length > 1 ? { ...undo, steps: undo.steps.slice(0, -1), failed: undefined } : undefined)
  else setBar({ ...undo, steps: result === 'unanswered' ? undo.steps : undo.steps.slice(-1), failed: result })
}

/** Takes in the list: a step it no longer has is taken back, here or on the other phone, and so may be what an undo was refused for. */
export function placeUndos(lambings: Known[]) {
  for (const undo of undos.get()) {
    const steps = lambings.find(({ id }) => id === undo.id)?.steps
    if (!steps) continue
    const has = (id: number) => steps.some((step) => step.id === id)
    const { failed } = undo
    const left = undo.steps.filter(({ id }) => has(id))
    // A step's time can be set, here or on the other phone: also that of the step an undo was refused for.
    const timed = <One extends LastStep>(step: One) => ({ ...step, at: steps.find(({ id }) => id === step.id)?.at ?? step.at })
    const moved = left.map(timed)
    const reason = failed && failed !== 'unanswered' && 'id' in failed ? failed : undefined
    if (!left.length) discardUndo(undo)
    else if (left.length < undo.steps.length) setBar({ ...undo, steps: moved, failed: undefined })
    else if (reason && !has(reason.id) && !openUndo()) {
      discardUndo(undo)
      settleUndo({ ...undo, steps: moved }, 'unanswered')
    } else if ([...left, ...(reason ? [reason] : [])].some((step) => timed(step).at !== step.at))
      undos.set(undos.get().map((one) => (one === undo ? { ...undo, steps: moved, failed: reason ? timed(reason) : failed } : one)))
  }
}

type Props = { undo: Undo; name: string; now: number; reason?: ReactNode; waits: boolean; busy: boolean; onTap: () => void }

/** What was saved and when, with «Angre», or that it is not taken back. */
export function UndoBar({ undo, name, now, reason, waits, busy, onTap }: Props) {
  const message = useId()
  const isSaved = !undo.failed
  const steps = isSaved ? undo.steps : undo.steps.slice(-1)
  const label = isSaved ? 'Angre' : isRefused(undo) ? 'Forkast' : 'Prøv igjen'
  return (
    <div data-lambing={undo.id} className={isSaved ? 'lv-undo' : 'lv-undo lv-undo-failed'}>
      {isSaved && <Icon d={CHECK} />}
      <p id={message}>
        {name}: {steps.map(({ id, kind, at }, i) => (
          <Fragment key={id}>{i > 0 && ' og '}<span className="whole">{kind !== steps[i - 1]?.kind && `${STEP_NAMES[kind]} `}{startTime(at, now)}</span></Fragment>
        ))}{!isSaved && ' er ikke angret.'}{reason && <> {reason}</>}
      </p>
      <button type="button" className="lv-btn lv-bare" aria-label={`${label}, ${name}`} aria-describedby={message} aria-disabled={waits} aria-busy={busy} onClick={onTap}>{label}</button>
    </div>
  )
}
