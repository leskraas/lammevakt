import { toTitle } from './Frame'
import { retryWaiting, undo, useStrip } from './marks'
import { tick } from './parts'
import { useGoingButton } from './Retry'

const endingOf = { saving: '', stored: '', unsaved: ' er ikke lagret.', kept: ' er ikke angret.' }

/**
 * What became of the marks, in the one place above the two buttons, so these never move. `onlyUnsaved`: on the pages without
 * the buttons, where only what is not stored or not taken back is worth the room. `onRetry`: what the page tries again with them.
 */
export function MarkStrip({ onlyUnsaved, onRetry }: { onlyUnsaved?: boolean; onRetry?: () => void }) {
  const said = useStrip()
  if (!said || (onlyUnsaved && said.state === 'stored')) return null
  const { names, state, busy } = said
  const isUnsaved = state === 'unsaved' || state === 'kept'
  const words = isUnsaved ? (busy ? 'Prøver' : 'Prøv igjen') : 'Angre'
  function press() {
    if (busy) return
    if (state !== 'unsaved') return void undo()
    retryWaiting()
    onRetry?.()
  }
  return (
    <div className={isUnsaved ? 'lv-slip lv-dashed' : 'lv-slip'}>
      {state === 'stored' && tick}
      {state === 'saving' && <span className="lv-tick lv-tick-room" />}
      <p>{names}{endingOf[state]}</p>
      {state === 'saving' ? <span className="lv-muted">Lagrer</span> : <StripButton busy={busy} name={`${words} ${names}`} onTap={press}>{words}</StripButton>}
    </div>
  )
}

/** One button for all its words, so it keeps the focus from «Angre» to «Prøv igjen». */
const StripButton = ({ busy, name, onTap, children }: { busy: boolean; name: string; onTap: () => void; children: string }) => (
  <button className="lv-word" ref={useGoingButton(toTitle)} type="button" aria-busy={busy} aria-label={name} onClick={onTap}>{children}</button>
)

/** The same for a screen reader, in one place that is there on every page. */
export function SaidOfMarks() {
  const said = useStrip()
  return <p className="heard" aria-live="polite">{said && `${said.names}${said.state === 'stored' ? ' er lagret.' : said.state === 'saving' ? '' : endingOf[said.state]}`}</p>
}
