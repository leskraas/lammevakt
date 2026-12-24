import { useHydrated } from '@tanstack/react-router'
import { KINDS } from './api'
import { check, hand, lamb } from './icon'
import { useMarks } from './marks'
import { timeOf } from './times'

/** What each kind of mark is called, on its button and once it is made. */
export const WORDS = {
  helped: { button: 'Måtte hjelpe', said: 'Måtte hjelpe', icon: hand, look: 'lv-btn' },
  lamb: { button: 'Lam født nå', said: 'Lam født', icon: lamb, look: 'lv-btn lv-main' },
}

/** The two buttons at the bottom edge, and the bar above them that says what became of a tap. */
export function MarkButtons({ now }: { now: () => number }) {
  const { bar, tap } = useMarks(now)
  const isReady = useHydrated() // before the script has loaded a tap is lost, so the buttons must not look ready
  const said = bar && `${WORDS[bar.kind].said} ${timeOf(bar.at)}`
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
          <button key={kind} type="button" className={WORDS[kind].look} aria-disabled={!isReady} onClick={() => isReady && tap(kind)}>{WORDS[kind].icon}{WORDS[kind].button}</button>
        ))}
      </div>
    </div>
  )
}
