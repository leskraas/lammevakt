import { useId, useState } from 'react'
import { allowedTimes, clockTime, isAllowed, MINUTE, nearestTime, rangeText, sameMinute, startTime } from './clock'
import type { Lambing } from './db.server'
import { Icon } from './Icon'
import { STEP_NAMES, type TimeTap } from './unsaved'

type Props = {
  steps: Lambing['steps']
  step: Lambing['steps'][number]
  now: number
  /** A new time that did not get through, and can be tried again. */
  unsaved?: TimeTap
  waits: boolean
  busy: boolean
  onSave: (at: number) => void
}

/** Sets one step's time. Nothing but «Lagre tid» changes the step. */
export function TimeForm({ steps, step, now, unsaved, waits, busy, onSave }: Props) {
  const [typed, setTyped] = useState<string>()
  const hint = useId()
  const shown = typed ?? clockTime((unsaved ?? step).at)
  const at = nearestTime(step.at, shown)
  const range = allowedTimes(steps, step, now)
  const isOutside = at === undefined || !isAllowed(at, range)
  const isUnsaved = !!unsaved && at !== undefined && sameMinute(at, unsaved.at) // not once the field has another time
  const allowed = rangeText(range, now)
  const name = STEP_NAMES[step.kind]

  return (
    <form
      className="lv-time" noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!isOutside) onSave(at)
      }}
    >
      {[5, 1].map((minutes) => (
        <button key={minutes} type="button" className="lv-btn" aria-disabled={busy} onClick={() => busy || setTyped(clockTime((at ?? step.at) - minutes * MINUTE))}>−{minutes} min</button>
      ))}
      <input type="time" className="lv-field" aria-label={`Ny tid for «${name}»`} aria-invalid={isOutside} aria-describedby={hint} value={shown} readOnly={busy} onChange={(event) => setTyped(event.target.value)} />
      <div id={hint} role="status">
        {isOutside ? <p className="said"><Icon d="M12 7v6M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />Må være {allowed}.</p>
          : isUnsaved ? <p className="lv-unsaved"><span><span className="whole">«{name}» {startTime(unsaved.at, now)}</span> er ikke lagret. Tiden er fortsatt {startTime(step.at, now)}.</span></p>
          : <p className="lv-small lv-muted">{allowed[0].toUpperCase() + allowed.slice(1)}</p>}
      </div>
      <button className="lv-btn lv-main" aria-disabled={waits || isOutside} aria-busy={busy}>{isUnsaved && !isOutside ? 'Prøv igjen' : 'Lagre tid'}</button>
    </form>
  )
}
