import { Link, useRouter } from '@tanstack/react-router'
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import { startTime } from './clock'
import type { Lambing } from './db.server'
import { Icon } from './Icon'
import { isRefused, type Undo } from './Undo'
import { STEP_NAMES } from './unsaved'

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
  /** The clock and what is not saved. */
  children: ReactNode
}

/** One lambing: its clock, each step with its time, and «Angre» for the last one. */
export function LambingPage({ lambing: { steps }, name, now, undo, reason, waits, busy, onUndo, children }: Props) {
  const leave = useLeave()
  const hasLeft = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const message = useId()
  const last = undo.steps.at(-1)!
  const lastStep = <span className="whole">«{STEP_NAMES[last.kind]}» {startTime(last.at, now)}</span>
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
    </main>
  )
}
