import { useLayoutEffect, useRef, useState } from 'react'

/** `work`, but no sooner than 600 ms after the tap: long enough to be read, and the second tap of a double tap still meets the button, not what lies behind it. */
export const unhurried = <T,>(work: Promise<T>) => Promise.allSettled([work, new Promise((done) => setTimeout(done, 600))]).then(() => work)

/** For a button that goes away: `onGone` then moves the focus on, if it was on the button. */
export function useGoingButton(onGone: () => void) {
  const button = useRef<HTMLButtonElement>(null)

  // Cleaned up while the button is still on the page, so the focus can move on instead of being lost.
  useLayoutEffect(() => {
    const mine = button.current!
    mine.addEventListener('click', () => mine.focus()) // Safari does not focus a button that is tapped
    return () => {
      if (document.activeElement === mine) onGone()
    }
  }, [])
  return button
}

/** «Prøv igjen». It goes away when an answer comes, and `onGone` then moves the focus on, if it was on the button. `about`: the id of the words that say what is missing, when there can be two. */
export function Retry({ ask, onGone, about }: { ask: () => Promise<void>; onGone: () => void; about?: string }) {
  const [busy, setBusy] = useState(false)
  const button = useGoingButton(onGone)

  async function retry() {
    if (busy) return
    setBusy(true)
    await unhurried(ask())
    setBusy(false)
  }
  return <button className="lv-btn" ref={button} type="button" aria-disabled={busy} aria-describedby={about} onClick={retry}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
}
