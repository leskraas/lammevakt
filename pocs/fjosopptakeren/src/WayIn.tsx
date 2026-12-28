import { useEffect, useRef, useState, type ReactNode } from 'react'
import { unhurried } from './Retry'

// What the pages about who is in have in common.

/** What the page says takes the focus when it takes another's place, for a screen reader too. */
export function Heading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true }) }, [])
  return <h2 className="lv-say lv-heading" ref={heading} tabIndex={-1}>{children}</h2>
}

export function TryAgain({ ask }: { ask: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  async function tap() {
    if (busy) return
    setBusy(true)
    await unhurried(ask()).catch(() => {})
    setBusy(false)
  }
  return <button className="lv-btn" aria-disabled={busy} onClick={tap}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
}

/** The number that stands on both, so that the right one is let in. */
export const TheNumber = ({ children }: { children: number }) => <p className="lv-num"><span className="lv-big">{children}</span></p>
