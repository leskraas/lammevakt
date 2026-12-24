import { Fragment } from 'react'

// What the list and the pages show the same way.

export const named = ({ name }: { name: string }) => name || 'Uten navn'
/** The element that has a lambing, in the list and in «Ferdige». */
export const rowOf = (id: number) => `lambing-${id}`

/** The number of a screen, with its unit. */
export const Big = ({ parts }: { parts: [number, string][] }) => (
  <span className="lv-big">
    {parts.map(([n, unit], i) => (
      <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>
    ))}
  </span>
)
