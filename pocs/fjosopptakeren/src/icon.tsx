import type { ReactNode } from 'react'

/** Drawn on a 24 px grid. A screen reader skips it: the words on the page say the same. */
export const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)

export const chevronLeft = icon(20, 2, <path d="M15 5l-7 7 7 7" />)
export const chevronRight = icon(20, 2, <path d="M9 5l7 7-7 7" />)
/** No answer. */
export const dashedRing = icon(20, 2, <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />)
