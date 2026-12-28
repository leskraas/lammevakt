import { useLayoutEffect, type RefObject } from 'react'

/** The page's heading, for a focus that has nowhere else to be. */
export const toTitle = () => document.querySelector('h1')?.focus({ preventScroll: true })

/** For a control that goes away by itself: `onGone` then moves the focus on, if it was there, instead of it being lost. */
export function usePassOn(control: RefObject<HTMLElement | null>, onGone: () => void) {
  // Cleaned up while the control is still on the page.
  useLayoutEffect(() => {
    const mine = control.current
    return () => {
      if (document.activeElement === mine) onGone()
    }
  }, [])
}
