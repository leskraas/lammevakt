import { Fragment, type ReactNode } from 'react'
import { dateOf, duration, minutesBetween, span } from './clock'
import type { Ended } from './db.server'
import { Page } from './Page'

const lambsOf = ({ steps }: Ended) => steps.filter(({ kind }) => kind === 'lamb').length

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
                <span><b>{nameOf(one)}</b> <span className="lv-small lv-muted">{span(one.steps[0].at, one.end.at)}</span></span>{' '}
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
  const took = duration(minutesBetween(from, lambing.end.at))
  return (
    <>
      <p className="lv-num"><Big parts={lambs ? [[lambs, 'lam']] : took} /> <span>{lambs ? `på ${took.flat().join(' ')}` : 'fra start til ferdig'}</span></p>
      <p className="lv-facts lv-muted">{dateOf(from)}</p>
    </>
  )
}
