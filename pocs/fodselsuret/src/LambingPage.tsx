import { type ReactNode, useId, useRef, useState } from 'react'
import type { LastStep } from './actions.server'
import { startTime } from './clock'
import type { Lambing } from './db.server'
import { type Place, Page } from './Page'
import { TimeForm } from './TimeForm'
import { isRefused, type Undo } from './Undo'
import { canRetry, STEP_NAMES, stepName, type Tap, type TimeTap } from './unsaved'

/** The button that opens and closes a step's form. */
export const toggleOf = (step: number) => `endre-${step}`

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
  /** What is not saved on this lambing. */
  unsaved: Tap[]
  frames: (taps: Tap[]) => ReactNode
  /** Sets the steps' times. A finished lambing has none to set. */
  time?: {
    /** The same steps as `steps`, of a lambing that goes on. */
    steps: Lambing['steps']
    /** The step whose new time is on its way. */
    saving?: number
    /** `onSettled` runs once it is saved, or never can be. */
    onSave: (step: Lambing['steps'][number], at: number, onSettled: () => void) => void
    /** A form was opened or closed, so the buttons below it moved. */
    onMoved: () => void
  }
  /** The clock, or how it went. */
  children: ReactNode
}

/** One lambing, ongoing or finished: each step with its time, the form that sets it while it goes on, and «Angre» for the last one. */
export function LambingPage({ back, name, steps, now, undo, reason, waits, busy, onUndo, unsaved, frames, time, children }: Props) {
  const message = useId()
  const last = undo.steps.at(-1)!
  const lastStep = <span className="whole">«{STEP_NAMES[last.kind]}» {startTime(last.at, now)}</span>
  const retries = time ? unsaved.filter((tap): tap is TimeTap => tap.kind === 'time' && canRetry(tap, time.steps, now)) : []
  const firstOpen = () => retries[0]?.step ?? steps.findLast(({ kind }) => kind !== 'finished')!.id
  const [open, setOpen] = useState<number | undefined>(firstOpen) // one form at a time
  const goesOn = !!time
  const [wentOn, setWentOn] = useState(goesOn)
  if (goesOn !== wentOn) {
    // Finished, or after «Angre «Ferdig»»: then the page opens anew, with the steps as they are now.
    setWentOn(goesOn)
    setOpen(firstOpen())
  }
  const openNow = useRef(open) // also for a save that began before another form was opened
  openNow.current = open
  const inForm = retries.find(({ step }) => step === open)

  return (
    <Page back={back} title={name}>
      {children}
      {frames(unsaved.filter((tap) => tap !== inForm))}
      <h2>Steg</h2>
      <ul className="lv-list">
        {steps.map((step, i) => {
          const isOpen = step.id === open
          const timed = time?.steps[i]
          return (
            <li key={step.id}>
              <p><b>{startTime(step.at, now)}</b> <span>{stepName(steps, step)}</span></p>
              {time && <button
                type="button" id={toggleOf(step.id)} className="lv-btn lv-bare" aria-label={`${isOpen ? 'Lukk' : 'Endre tid'}, ${stepName(steps, step)}`}
                onClick={() => {
                  time.onMoved()
                  setOpen(isOpen ? undefined : step.id)
                }}
              >
                {isOpen ? 'Lukk' : 'Endre tid'}
              </button>}
              {time && timed && isOpen && (
                <TimeForm
                  steps={time.steps} step={timed} now={now} unsaved={inForm} waits={waits} busy={time.saving === timed.id}
                  onSave={(at) => time.onSave(timed, at, () => {
                    if (openNow.current !== step.id) return
                    setOpen(undefined)
                    document.getElementById(toggleOf(step.id))?.focus({ preventScroll: true })
                  })}
                />
              )}
            </li>
          )
        })}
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
