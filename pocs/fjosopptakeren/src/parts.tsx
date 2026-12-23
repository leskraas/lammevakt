import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { duration } from './times'

export const Num = ({ ms, words, over }: { ms: number; words: string; over?: boolean }) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {duration(ms).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)

export function Retry({ ask, onGone }: { ask: () => Promise<void>; onGone: () => void }) {
  const [busy, setBusy] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  // Cleaned up while the button is still on the page, so the focus can move on instead of being lost.
  useLayoutEffect(() => {
    const mine = button.current
    return () => {
      if (document.activeElement === mine) onGone()
    }
  }, [])

  async function retry() {
    if (busy) return
    setBusy(true)
    await Promise.all([ask(), new Promise((done) => setTimeout(done, 600))]) // long enough to be read
    setBusy(false)
  }
  return <button className="lv-btn" ref={button} type="button" aria-disabled={busy} onClick={retry}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
}

export const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)
