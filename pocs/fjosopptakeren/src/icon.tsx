import type { ReactNode } from 'react'

/** Drawn on a 24 px grid. A screen reader skips it: the words on the page say the same. */
export const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)

export const chevronLeft = icon(20, 2, <path d="M15 5l-7 7 7 7" />)
export const chevronRight = icon(20, 2, <path d="M9 5l7 7-7 7" />)
/** Pictures come. */
export const ringWithDot = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none" /></>)
/** No pictures. */
export const ringWithSlash = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M6 18L18 6" /></>)
/** No answer. */
export const dashedRing = icon(20, 2, <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />)
const barnShape = <><path d="M3 11 12 4l9 7v9H3z" /><path d="M9 20v-6h6v6" /></>
/** Where there is no picture. */
export const barnIcon = icon(26, 2, barnShape)
/** «Fjøset», and Lammevakt itself in an alert. */
export const barn = icon(25, 2, barnShape)
export const moon = icon(25, 2, <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />)
export const people = icon(25, 2, <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.5 2.5 3.5 5.5" /></>)
export const camera = icon(25, 2, <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>)
export const check = icon(20, 2, <path d="M5 12.5l4.5 4.5L19 7.5" />)
export const bell = icon(22, 2, <><path d="M6 16v-5.5a6 6 0 0 1 12 0V16l1.8 2H4.2z" /><path d="M10 21.5h4" /></>)
/** Alerts are off. */
export const bellOff = icon(22, 2, <><path d="M9 5.3a6 6 0 0 1 9 5.2V14M6 9.5V16l-1.8 2H17" /><path d="M10 21.5h4M3.5 4l17 17" /></>)
/** The film of the night. */
export const play = icon(18, 2, <path d="M7 4.5v15l12-7.5z" fill="currentColor" />)
const lambShape = <><path d="M8 9.2C8 6.6 9.8 5 12 5s4 1.6 4 4.2v4.6c0 3-1.7 5.4-4 5.4s-4-2.4-4-5.4z" /><path d="M8 9.6C6.2 7.8 4.1 7.7 2.8 8.7c.7 2 2.8 3.1 5.2 2.9M16 9.6c1.8-1.8 3.9-1.9 5.2-.9-.7 2-2.8 3.1-5.2 2.9" /><path d="M10.9 15.6h2.2" /></>
export const lamb = icon(22, 2, lambShape)
/** «Fødsler». */
export const lambTab = icon(25, 2, lambShape)
