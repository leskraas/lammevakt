import { createFileRoute } from '@tanstack/react-router'
import { Fragment } from 'react'
import { allMarks } from '../api'
import { Frame, toTitle } from '../Frame'
import { learnMarks, marksAnswered, SAID } from '../marks'
import { Retry } from '../Retry'
import { dateOf, groupBy, inNorway, timeOf } from '../times'
import { useAnswer } from '../useAnswer'

export const Route = createFileRoute('/merkinger')({ component: Page, head: () => ({ meta: [{ title: 'Merkinger, Lammevakt' }] }) })

/** Asks when it is opened and never again by itself, since a new row would move the others. A mark on its way is waited for, or it would be missing, and so is «Angre», or its mark would look as if it stays. */
function Page() {
  const { answer: marks, silent, ask } = useAnswer(async (signal) => {
    await marksAnswered(signal)
    const all = await allMarks({ signal })
    learnMarks(all)
    return all
  })
  return (
    <Frame back={{ to: '/natta', label: 'Natta' }} tab="/natta">
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Merkinger</h1>
        <div role="status">
          {marks?.length ? <p className="heard">Merkingene er hentet</p>
            : <p className={silent ? undefined : 'lv-muted'}>{marks ? 'Trykk «Lam født nå» på Fjøset, så kommer merket her.' : silent ? 'Får ikke kontakt med Lammevakt' : 'Henter merkingene'}</p>}
        </div>
        {silent && <Retry ask={ask} onGone={toTitle} />}
        {marks && groupBy(marks, dateInNorway).map((ofDate) => (
          <Fragment key={ofDate[0].id}>
            <h2 className="lv-h3">{dateOf(ofDate[0].at)}</h2>
            <ol className="lv-glass lv-rows">
              {ofDate.map(({ id, kind, at, by }) => <li className="lv-row" key={id}><span><b>{SAID[kind]} {timeOf(at)}</b>{by && <small>{by}</small>}</span></li>)}
            </ol>
          </Fragment>
        ))}
      </div>
    </Frame>
  )
}

/** The same date in another year is another one. */
function dateInNorway(at: number) {
  const { year, month, day } = inNorway(at)
  return `${year} ${month} ${day}`
}
