import { useContext, useRef, useState } from 'react'
import { FootNote } from '../Frame'

type Props = { sky: string; name?: string; onJoin: (name: string) => void; onExample: () => void }

/** The first screen: what Lammevakt is, and a name. No form: a page in a closed frame, as the one-file version is shown in, may not send one. */
export function Welcome({ sky, name: given = '', onJoin, onExample }: Props) {
  const [name, setName] = useState(given)
  const note = useContext(FootNote)
  const field = useRef<HTMLInputElement>(null)
  const join = () => (name.trim() ? onJoin(name.trim()) : field.current?.focus())
  return (
    <div className="lv-page lv-welcome">
      <div className="lv-sky" aria-hidden="true"><img src={sky} alt="" /></div>
      <main className="lv-main-part">
        <div className="lv-body">
          <h1 className="lv-hello">Se fjøset fra senga.</h1>
          <p>Slår du på varsler, får du beskjed når bildene stopper.</p>
          <label>Hva heter du?
            <input ref={field} className="lv-field" value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" autoCapitalize="words" spellCheck={false} maxLength={24} enterKeyHint="go" onKeyDown={(event) => { if (event.key === 'Enter') join() }} />
          </label>
          <button className="lv-btn lv-main" onClick={join}>Bli med</button>
          <button className="lv-btn lv-bare" onClick={onExample}>Se en natt</button>
        </div>
      </main>
      {note && <p className="lv-note">{note}</p>}
    </div>
  )
}
