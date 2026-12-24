import { type ReactNode, useId } from 'react'
import type { LastStep } from './actions.server'
import { startTime } from './clock'
import { type Place, Page } from './Page'
import { isRefused, type Undo } from './Undo'
import { STEP_NAMES } from './unsaved'

type Props = {
  back: Place
  name: string
  /** Also «Ferdig», on a finished one. */
  steps: LastStep[]
  /** A time long before this one has its date. */
  now: number
  /** What «Angre» takes back. One that failed says so in the button's place. */
  undo: Undo
  /** Why the server refused it. */
  reason?: ReactNode
  waits: boolean
  busy: boolean
  onUndo: () => void
  /** The clock, or how it went, and what is not saved. */
  children: ReactNode
}

/** One lambing, ongoing or finished: each step with its time, and «Angre» for the last one. */
export function LambingPage({ back, name, steps, now, undo, reason, waits, busy, onUndo, children }: Props) {
  const message = useId()
  const last = undo.steps.at(-1)!
  const lastStep = <span className="whole">«{STEP_NAMES[last.kind]}» {startTime(last.at, now)}</span>
  const lambs = steps.filter(({ kind }) => kind === 'lamb')

  return (
    <Page back={back} title={name}>
      {children}
      <h2>Steg</h2>
      <ul className="lv-list">
        {steps.map((step) => (
          <li key={step.id}>
            <b>{startTime(step.at, now)}</b> <span>{STEP_NAMES[step.kind]}{step.kind === 'lamb' && `, lam ${lambs.indexOf(step) + 1}`}</span>
          </li>
        ))}
      </ul>
      {/* The same button all the time, so it keeps the focus. */}
      <div className={undo.failed ? 'undo lv-unsaved' : 'undo'}>
        {undo.failed && <p id={message} role="alert">{lastStep} er ikke angret.{reason && <> {reason}</>}</p>}
        <button type="button" className={isRefused(undo) ? 'lv-btn lv-bare' : 'lv-btn'} aria-describedby={undo.failed && message} aria-disabled={waits} aria-busy={busy} onClick={onUndo}>
          {!undo.failed ? <span>Angre {lastStep}</span> : isRefused(undo) ? 'Forkast' : 'Prøv igjen'}
        </button>
      </div>
    </Page>
  )
}
