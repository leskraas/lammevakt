import { useHydrated } from '@tanstack/react-router'
import { useId } from 'react'
import { KINDS } from './api'
import { check, hand, lamb } from './icon'
import { useMarks, type Moment } from './marks'
import { useGoingButton } from './Retry'
import { timeOf, timeWithSecondsOf } from './times'

/** What each kind of mark is called, on its button and once it is made. */
export const WORDS = {
  helped: { button: 'Måtte hjelpe', said: 'Måtte hjelpe', icon: hand, look: 'lv-btn' },
  lamb: { button: 'Lam født nå', said: 'Lam født', icon: lamb, look: 'lv-btn lv-main' },
}

/**
 * The two buttons at the bottom edge, and the bar above them that says what became of a tap.
 * The time of a picture to mark stands under the words. `onUndone` gets the focus when «Angre» goes away with it.
 */
export function MarkButtons({ onUndone, ...moment }: Moment & { onUndone: () => void }) {
  const { bar, tap, undo } = useMarks(moment)
  const fromPicture = 'picture' in moment
  const at = fromPicture ? moment.picture?.receivedAt : undefined
  const isReady = useHydrated() && (!fromPicture || at !== undefined) // before the script has loaded a tap is lost, so the buttons must not look ready
  const said = bar && `${WORDS[bar.kind].said} ${(fromPicture ? timeWithSecondsOf : timeOf)(bar.at)}`
  const words = useId()
  const state = bar?.state
  const failed = state === 'failed' || state === 'kept'
  return (
    <div className="lv-marks">
      <div role="status">
        {bar && (
          <div className={failed ? 'lv-undo lv-undo-failed' : 'lv-undo'}>
            {!failed && (state === 'stored' ? <span className="lv-check" role="img" aria-label="Lagret">{check}</span> : <span className="lv-check" />)}
            <p id={words}>{said}{state === 'failed' && ' er ikke lagret.'}{state === 'kept' && ' er ikke angret.'}</p>
            {state === 'saving' && <span className="lv-muted">Lagrer</span>}
            {/* One button for both words, so it keeps the focus from «Angre» to «Prøv igjen». */}
            {(state === 'stored' || state === 'kept') && <UndoButton isBusy={!!bar.undoing} about={words} onTap={undo} onGone={onUndone}>{state === 'kept' ? 'Prøv igjen' : 'Angre'}</UndoButton>}
          </div>
        )}
      </div>
      <div className="lv-dock">
        {KINDS.map((kind) => (
          <button key={kind} type="button" className={WORDS[kind].look} aria-disabled={!isReady} onClick={() => isReady && tap(kind)}>
            {fromPicture ? <span>{WORDS[kind].said} <small>{at === undefined ? '\u00a0' : timeWithSecondsOf(at)}</small></span> : <>{WORDS[kind].icon}{WORDS[kind].button}</>}
          </button>
        ))}
      </div>
    </div>
  )
}

type UndoProps = { isBusy: boolean; about: string; onTap: () => void; onGone: () => void; children: string }

function UndoButton({ isBusy, about, onTap, onGone, children }: UndoProps) {
  const button = useGoingButton(onGone)
  return <button className="lv-btn lv-bare" ref={button} type="button" aria-busy={isBusy} aria-describedby={about} onClick={onTap}>{children}</button>
}
