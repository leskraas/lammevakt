import { Link, useRouter } from '@tanstack/react-router'
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { allowedTimes, isAllowed, startTime } from './clock'
import type { Lambing } from './db.server'
import { Icon } from './Icon'
import { TimeForm } from './TimeForm'
import { isRefused, type Undo } from './Undo'
import { STEP_NAMES, type Tap, type TimeTap } from './unsaved'

/** Whether a new time that is not saved can be tried again, by the steps as they are now. */
export function canRetry(tap: TimeTap, steps: Lambing['steps'], now: number) {
  const step = steps.find(({ id }) => id === tap.step)
  return !!step && isAllowed(tap.at, allowedTimes(steps, step, now))
}

/** Back to the list as the phone's own back does, or in this page's place when the app was opened on it. */
export function useLeave() {
  const router = useRouter()
  return () => (router.history.canGoBack() ? router.history.back() : void router.navigate({ to: '/', replace: true }))
}

type Props = {
  lambing: Lambing
  name: string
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
  /** The step whose new time is on its way. */
  savingTime?: number
  /** `onSettled` runs once it is saved, or never can be. */
  onSaveTime: (step: Lambing['steps'][number], at: number, onSettled: () => void) => void
  /** A form was opened or closed, so the buttons below it moved. */
  onMoved: () => void
  /** The clock. */
  children: ReactNode
}

/** One lambing: its clock, each step with its time and the form that sets it, and «Angre» for the last one. */
export function LambingPage({ lambing: { steps }, name, now, undo, reason, waits, busy, onUndo, unsaved, frames, savingTime, onSaveTime, onMoved, children }: Props) {
  const leave = useLeave()
  const hasLeft = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const message = useId()
  const last = undo.steps.at(-1)!
  const lastStep = <span className="whole">«{STEP_NAMES[last.kind]}» {startTime(last.at, now)}</span>
  const retries = unsaved.filter((tap): tap is TimeTap => tap.kind === 'time' && canRetry(tap, steps, now))
  const [open, setOpen] = useState<number | undefined>((retries[0] ?? { step: steps.at(-1)!.id }).step) // one form at a time
  const inForm = retries.find(({ step }) => step === open)
  const lambs = steps.filter(({ kind }) => kind === 'lamb')

  // Each time: what had the focus may be gone, and Safari never focuses a tapped button.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) heading.current!.focus({ preventScroll: true })
  })

  return (
    <main className="page">
      <header className="lv-top">
        <Link
          to="/" className="lv-btn lv-bare lv-back"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            if (!hasLeft.current) leave() // a second tap would go back once more, out of the app
            hasLeft.current = true
          }}
        >
          <Icon d="M15 5l-7 7 7 7" />I gang
        </Link>
      </header>
      <h1 ref={heading} tabIndex={-1}>{name}</h1>
      {children}
      {frames(unsaved.filter((tap) => tap !== inForm))}
      <h2>Steg</h2>
      <ul className="lv-list">
        {steps.map((step) => {
          const name = `${STEP_NAMES[step.kind]}${step.kind === 'lamb' ? `, lam ${lambs.indexOf(step) + 1}` : ''}`
          const isOpen = step.id === open
          const toggle = `endre-${step.id}`
          return (
            <li key={step.id}>
              <p><b>{startTime(step.at, now)}</b> <span>{name}</span></p>
              <button
                type="button" id={toggle} className="lv-btn lv-bare" aria-label={`${isOpen ? 'Lukk' : 'Endre tid'}, ${name}`}
                onClick={() => {
                  onMoved()
                  setOpen(isOpen ? undefined : step.id)
                }}
              >
                {isOpen ? 'Lukk' : 'Endre tid'}
              </button>
              {isOpen && (
                <TimeForm
                  steps={steps} step={step} now={now} unsaved={inForm} waits={waits} busy={savingTime === step.id}
                  onSave={(at) => onSaveTime(step, at, () => {
                    setOpen((now) => (now === step.id ? undefined : now)) // another one may be open by now
                    document.getElementById(toggle)?.focus({ preventScroll: true })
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
    </main>
  )
}
