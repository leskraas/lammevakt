import type { ReactNode } from 'react'

/** Drawn on a 24 px grid. A screen reader skips it: the words on the page say the same. */
export const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)

export const chevronLeft = icon(20, 2, <path d="M15 5l-7 7 7 7" />)
export const chevronRight = icon(20, 2, <path d="M9 5l7 7-7 7" />)
/** No answer. */
export const dashedRing = icon(20, 2, <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />)
/** Where there is no picture. */
export const barnIcon = icon(56, 1.3, <><path d="M3 20V9.5L12 4l9 5.5V20" /><path d="M8 20v-7h8v7" /><path d="M8 13l8 7M16 13l-8 7" /></>)
