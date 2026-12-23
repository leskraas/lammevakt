import { Fragment, useId } from 'react'
import type { LastStep } from './actions.server'
import { startTime } from './clock'
import { CHECK, Icon } from './Icon'
import { store } from './store'
import { STEP_NAMES } from './unsaved'

/** The steps of one lambing that were saved together. Only the last one can be taken back. */
export type Undo = {
  id: number
  name: string
  steps: LastStep[]
  /** The server has not answered an undo of the last step. */
  isUnanswered?: boolean
  /** Why it can never be taken back: the step that came after it. */
  refused?: LastStep
}

/** The bar, after those the server refused, which stay until the farmer discards them. */
export const undos = store<Undo[]>([])
/** Puts this in the bar's place, or nothing. */
export const setBar = (bar?: Undo) => undos.set([...undos.get().filter(({ refused }) => refused), ...(bar ? [bar] : [])])

/** After a step is saved. The ones saved by the same tap share the bar. */
export function offerUndo({ id, name }: { id: number; name: string }, step: LastStep) {
  const open = undos.get().find((undo) => undo.id === id && !undo.refused)
  setBar({ id, name, steps: [...(open?.steps ?? []), step] })
}

type Props = { undo: Undo; name: string; now: number; reason?: string; waits: boolean; busy: boolean; onTap: () => void }

/** What was saved and when, with «Angre», or that it is not taken back. */
export function UndoBar({ undo, name, now, reason, waits, busy, onTap }: Props) {
  const message = useId()
  const isSaved = !undo.isUnanswered && !undo.refused
  const steps = isSaved ? undo.steps : undo.steps.slice(-1)
  const label = undo.refused ? 'Forkast' : undo.isUnanswered ? 'Prøv igjen' : 'Angre'
  return (
    <div className={isSaved ? 'lv-undo' : 'lv-undo lv-undo-failed'}>
      {isSaved && <Icon d={CHECK} />}
      <p id={message}>
        {name}: {steps.map(({ id, kind, at }, i) => (
          <Fragment key={id}>{i > 0 && ' og '}<span className="whole">{kind !== steps[i - 1]?.kind && `${STEP_NAMES[kind]} `}{startTime(at, now)}</span></Fragment>
        ))}{!isSaved && ` er ikke angret.${reason ? ` ${reason}` : ''}`}
      </p>
      <button type="button" className="lv-btn lv-bare" aria-label={`${label}, ${name}`} aria-describedby={message} aria-disabled={waits} aria-busy={busy} onClick={onTap}>{label}</button>
    </div>
  )
}
