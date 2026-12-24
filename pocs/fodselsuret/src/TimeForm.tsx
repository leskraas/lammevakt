import { useId, useState } from 'react'
import { allowedTimes, clockTime, isAllowed, MINUTE, nearestTime, rangeText, sameMinute, startTime } from './clock'
import type { Lambing } from './db.server'
import { ALERT, Icon } from './Icon'
import { stepName, type TimeTap } from './unsaved'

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
  const [hint, outside] = [useId(), useId()]
  const shown = typed ?? clockTime((unsaved ?? step).at)
  const at = nearestTime(step.at, shown)
  const range = allowedTimes(steps, step, now)
  const isOutside = at === undefined || !isAllowed(at, range)
  const isSame = !!unsaved && at !== undefined && sameMinute(at, unsaved.at) // not once the field has another time
  const allowed = rangeText(range, now)
  const name = stepName(steps, step)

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
      <input type="time" className="lv-field" aria-label={`Ny tid for «${name}»`} aria-invalid={isOutside} aria-describedby={isOutside ? outside : hint} value={shown} readOnly={busy} onChange={(event) => setTyped(event.target.value)} />
      {/* All in one place, with room for the tallest, so the buttons never move. The range changes with the clock, so it is not read aloud. */}
      <div>
        <p id={hint} className={isOutside || unsaved ? 'lv-small lv-muted lv-off' : 'lv-small lv-muted'}>{allowed[0].toUpperCase() + allowed.slice(1)}</p>
        <div role="status">
          <p id={outside} className={isOutside ? 'said' : 'said lv-off'}><Icon d={ALERT} />Må være {allowed}.</p>
          {unsaved && <p className={isOutside ? 'lv-unsaved lv-off' : 'lv-unsaved'}><span><span className="whole">«{name}» {startTime(unsaved.at, now)}</span> er ikke lagret. Tiden er fortsatt {startTime(step.at, now)}.</span></p>}
        </div>
      </div>
      <button className="lv-btn lv-main" aria-disabled={waits || isOutside} aria-busy={busy}>{isSame && !isOutside ? 'Prøv igjen' : 'Lagre tid'}</button>
    </form>
  )
}
