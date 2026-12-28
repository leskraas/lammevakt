import { useContext, useRef, useState } from 'react'
import { FootNote } from '../Frame'

type Props = {
  sky: string; name?: string; title?: string; about?: string; onJoin: (name: string) => void
  /** Without it there is no way to the example night: an invited person has one thing to do. */
  onExample?: () => void
  busy?: boolean
  /** What went wrong. */
  says?: string
}

/** The first screen: what Lammevakt is, and a name. No form: a page in a closed frame, as the one-file version is shown in, may not send one. */
export function Welcome({ sky, name: given = '', title = 'Se fjøset fra senga.', about = 'Slår du på varsler, får du beskjed når bildene stopper.', onJoin, onExample, busy, says }: Props) {
  const [name, setName] = useState(given)
  const note = useContext(FootNote)
  const field = useRef<HTMLInputElement>(null)
  const join = () => (name.trim() ? onJoin(name.trim()) : field.current?.focus())
  return (
    <div className="lv-page lv-welcome">
      <div className="lv-sky" aria-hidden="true"><img src={sky} alt="" /></div>
      <main className="lv-main-part">
        <div className="lv-body">
          <h1 className="lv-hello">{title}</h1>
          <p>{about}</p>
          <label>Hva heter du?
            <input ref={field} className="lv-field" value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" autoCapitalize="words" spellCheck={false} maxLength={24} enterKeyHint="go" onKeyDown={(event) => { if (event.key === 'Enter') join() }} />
          </label>
          {says !== undefined && <p className="lv-small" role="status">{says}</p>}
          <button className="lv-btn lv-main" aria-disabled={busy} onClick={busy ? undefined : join}>Bli med</button>
          {onExample && <button className="lv-btn lv-bare" onClick={onExample}>Se en natt</button>}
        </div>
      </main>
      {note && <p className="lv-note">{note}</p>}
    </div>
  )
}
