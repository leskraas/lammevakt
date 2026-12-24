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
export const check = icon(20, 2, <path d="M5 12.5l4.5 4.5L19 7.5" />)
export const bell = icon(22, 2, <><path d="M6 16v-5.5a6 6 0 0 1 12 0V16l1.8 2H4.2z" /><path d="M10 21.5h4" /></>)
/** Alerts are off. */
export const bellOff = icon(22, 2, <><path d="M9 5.3a6 6 0 0 1 9 5.2V14M6 9.5V16l-1.8 2H17" /><path d="M10 21.5h4M3.5 4l17 17" /></>)
export const hand = icon(22, 2, <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1-6 6c-2.6 0-4-1.2-5.2-3.4L4 13.6a1.5 1.5 0 0 1 2.6-1.4L8 14" />)
export const lamb = icon(22, 2, <><path d="M8 9.2C8 6.6 9.8 5 12 5s4 1.6 4 4.2v4.6c0 3-1.7 5.4-4 5.4s-4-2.4-4-5.4z" /><path d="M8 9.6C6.2 7.8 4.1 7.7 2.8 8.7c.7 2 2.8 3.1 5.2 2.9M16 9.6c1.8-1.8 3.9-1.9 5.2-.9-.7 2-2.8 3.1-5.2 2.9" /><path d="M10.9 15.6h2.2" /></>)
