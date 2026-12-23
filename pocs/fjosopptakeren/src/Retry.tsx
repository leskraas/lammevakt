import { useLayoutEffect, useRef, useState } from 'react'

/** «Prøv igjen». It goes away when an answer comes, and `onGone` then moves the focus on, if it was on the button. */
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
    button.current?.focus() // Safari does not focus a button that is tapped
    if (busy) return
    setBusy(true)
    await Promise.all([ask(), new Promise((done) => setTimeout(done, 600))]) // long enough to be read
    setBusy(false)
  }
  return <button className="lv-btn" ref={button} type="button" aria-disabled={busy} onClick={retry}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
}
