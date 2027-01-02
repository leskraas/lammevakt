import { useState } from 'react'
import { nearestTime } from '../clock'
import { allowedTimes, earliest, isAllowed, stepName, type Born } from '../lambing'
import { Sheet } from '../Sheet'
import { HOUR, MINUTE, tenOf, timeOf } from '../times'
import { Way } from '../way'

/** The ewe or the pen of a lambing. `title`: what the sheet is for, when that isn't only the name. */
export function NameSheet({ title, name = '', save, onSave, onClosed }: { title?: string; name?: string; save: string; onSave: (name: string) => void; onClosed: () => void }) {
  const [typed, setTyped] = useState(name)
  return (
    <Sheet label={title ?? 'Endre navn'} onClosed={onClosed}>
      {(close) => (
        <form className="lv-form" onSubmit={(event) => { event.preventDefault(); const given = typed.trim(); if (title || given) { close(); if (title || given !== name) onSave(given) } }}>
          {title && <h2 className="lv-say">{title}</h2>}
          <label>Søye eller binge<input className="lv-field" value={typed} maxLength={40} autoComplete="off" enterKeyHint="done" onChange={(event) => setTyped(event.target.value)} /></label>
          <button className="lv-btn lv-main">{save}</button>
          <button className="lv-btn lv-bare" type="button" onClick={close}>Avbryt</button>
        </form>
      )}
    </Sheet>
  )
}

type TimeProps = { born: Born; at: number; now: number; onSave: (at: number) => void; onRemove: () => void; onClosed: () => void }
/** The time of one step: between the step before it and the one after. Nothing but «Lagre tid» changes it. */
export function TimeSheet({ born: { steps, end }, at: i, now, onSave, onRemove, onClosed }: TimeProps) {
  const step = steps[i], name = stepName(steps, i)
  const [typed, setTyped] = useState(timeOf(step.at))
  const all = end ? [...steps, { id: Infinity, kind: 'finished' as const, at: end.at }] : steps
  const range = allowedTimes(all, step.id, now), from = range.from ?? earliest(step) - HOUR
  const at = nearestTime(step.at, typed), isOutside = at === undefined || !isAllowed(at, { ...range, from })
  return (
    <Sheet label={`Endre ${name}`} onClosed={onClosed}>
      {(close) => (
        <form className="lv-form" noValidate onSubmit={(event) => { event.preventDefault(); if (!isOutside) { close(); onSave(at) } }}>
          <h2 className="lv-say">{name}</h2>
          <div className="lv-when">
            {[5, 1].map((minutes) => <button key={minutes} className="lv-btn" type="button" onClick={() => setTyped(timeOf((at ?? step.at) - minutes * MINUTE))}>−{minutes} min</button>)}
            <input className="lv-field" type="time" aria-label="Klokkeslett" aria-invalid={isOutside} value={typed} onChange={(event) => setTyped(event.target.value)} />
          </div>
          <p className={isOutside ? 'lv-small' : 'lv-small lv-muted'} role="status">Mellom {timeOf(from)} og {timeOf(range.to)}.{isOutside && ' Velg en tid der.'}</p>
          <button className="lv-btn lv-main" aria-disabled={isOutside}>Lagre tid</button>
          <div className="lv-two lv-equal">
            <Way className="lv-btn lv-bare" to={`/natta/${tenOf(step.at)}`}>Se bildene</Way>
            <button className="lv-btn lv-bare" type="button" onClick={() => { close(); onRemove() }}>Fjern steget</button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
