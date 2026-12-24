import { useHydrated } from '@tanstack/react-router'
import { KINDS, type Kind, type Picture } from './api'
import { check, hand, lamb } from './icon'
import { useMarks } from './marks'
import { timeOf, timeWithSecondsOf } from './times'

const WORDS = {
  helped: { button: 'Måtte hjelpe', said: 'Måtte hjelpe', icon: hand, look: 'lv-btn' },
  lamb: { button: 'Lam født nå', said: 'Lam født', icon: lamb, look: 'lv-btn lv-main' },
}

/**
 * The two buttons at the bottom edge, and the bar above them that says what became of a tap.
 * A tap marks the time `now` gives, or exactly the time of `picture`, which then stands under the words.
 */
export function MarkButtons(marks: { now: () => number } | { picture: Picture | undefined }) {
  const { bar, tap } = useMarks()
  const fromPicture = 'picture' in marks
  const at = fromPicture ? marks.picture?.receivedAt : undefined
  const isReady = useHydrated() && (!fromPicture || at !== undefined) // before the script has loaded a tap is lost, so the buttons must not look ready
  const said = bar && `${WORDS[bar.kind].said} ${(fromPicture ? timeWithSecondsOf : timeOf)(bar.at)}`
  const press = (kind: Kind) => (fromPicture ? at !== undefined && tap(kind, at, true) : tap(kind, marks.now(), false))
  return (
    <div className="lv-marks">
      <div role="status">
        {bar?.state === 'failed' ? (
          <div className="lv-undo lv-undo-failed"><p>{said} er ikke lagret.</p></div>
        ) : bar && (
          <div className="lv-undo">
            {bar.state === 'stored' ? <span className="lv-check" role="img" aria-label="Lagret">{check}</span> : <span className="lv-check" />}
            <p>{said}</p>
            <span className="lv-muted">{bar.state === 'saving' && 'Lagrer'}</span>
          </div>
        )}
      </div>
      <div className="lv-dock">
        {KINDS.map((kind) => (
          <button key={kind} type="button" className={WORDS[kind].look} aria-disabled={!isReady} onClick={() => isReady && press(kind)}>
            {fromPicture ? <span>{WORDS[kind].said} <small>{at === undefined ? '\u00a0' : timeWithSecondsOf(at)}</small></span> : <>{WORDS[kind].icon}{WORDS[kind].button}</>}
          </button>
        ))}
      </div>
    </div>
  )
}
