import { Fragment, type ReactNode } from 'react'
import { clockTime, dateOf, duration, isLong, minutesBetween } from './clock'
import type { Ended } from './db.server'
import { Page } from './Page'

const lambsOf = ({ steps }: Ended) => steps.filter(({ kind }) => kind === 'lamb').length

/** «5. april, 11:31–14:34», and the last date too when the times alone would mislead. It breaks only between the date and the times, or between the two ends. */
const Span = ({ from, to }: { from: number; to: number }) => (
  <>
    <span className="whole">{dateOf(from)},</span>{' '}
    {isLong(from, to)
      ? <><span className="whole">{clockTime(from)}–</span><span className="whole">{dateOf(to)} {clockTime(to)}</span></>
      : <span className="whole">{clockTime(from)}–{clockTime(to)}</span>}
  </>
)

/** The number of a screen, with its unit. */
export const Big = ({ parts }: { parts: [number, string][] }) => (
  <span className="lv-big">
    {parts.map(([n, unit], i) => (
      <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>
    ))}
  </span>
)

/** «Ferdige»: the finished lambings, each a link that `linkTo` makes. */
export function EndedPage({ ended, nameOf, rowOf, linkTo }: {
  ended: Ended[]
  nameOf: (one: Ended) => string
  rowOf: (id: number) => string
  linkTo: (id: number, children: ReactNode) => ReactNode
}) {
  return (
    <Page back="/" title="Ferdige">
      {ended.length === 0 ? <p className="lv-muted">Ingen ferdige fødsler ennå.</p> : (
        <ul className="lv-list ended">
          {ended.map((one) => (
            <li key={one.id} id={rowOf(one.id)} tabIndex={-1}>
              {linkTo(one.id, <>
                <span><b>{nameOf(one)}</b> <span className="lv-small lv-muted"><Span from={one.steps[0].at} to={one.end.at} /></span></span>{' '}
                {lambsOf(one) > 0 && <span className="whole">{lambsOf(one)} lam</span>}
              </>)}
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

/** How a finished lambing went, in the clock's place. */
export function Summary({ lambing }: { lambing: Ended }) {
  const lambs = lambsOf(lambing)
  const from = lambing.steps[0].at
  const to = lambing.end.at
  const took = duration(minutesBetween(from, to))
  const [first, last] = [dateOf(from), dateOf(to)]
  return (
    <>
      <p className="lv-num"><Big parts={lambs ? [[lambs, 'lam']] : took} /> <span>{lambs ? `på ${took.flat().join(' ')}` : 'fra start til ferdig'}</span></p>
      <p className="lv-facts lv-muted">{isLong(from, to) && last !== first ? `${first}–${last}` : first}</p>
    </>
  )
}
