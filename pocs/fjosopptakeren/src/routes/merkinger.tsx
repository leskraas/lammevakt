import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { allMarks, type Mark } from '../api'
import { Frame } from '../Frame'
import { SAID, useMarkSlip } from '../MarkButtons'
import { marksAnswered } from '../marks'
import { Retry } from '../Retry'
import { dateOf, groupBy, inNorway, PATIENCE, timeOf } from '../times'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/merkinger')({ component: Marks, head: () => ({ meta: [{ title: 'Merkinger, Lammevakt' }] }) })

/** Asks when it is opened and never again by itself, since a new row would move the others. A mark on its way is waited for, or it would be missing, and so is «Angre», or its mark would look as if it stays. */
function Marks() {
  const [said, setSaid] = useState<Mark[] | 'asking' | 'silent'>('asking')
  const question = useRef<AbortController>(null)

  async function ask() {
    question.current?.abort() // so they never pile up on a slow line
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    const answer = await marksAnswered(mine.signal).then(() => allMarks({ signal: mine.signal })).catch(() => 'silent' as const)
    clearTimeout(limit)
    if (mine === question.current) setSaid(answer)
  }
  useEffect(() => {
    ask()
    return () => {
      question.current?.abort()
      question.current = null
    }
  }, [])

  const marks = typeof said === 'string' ? [] : said
  return (
    <Frame back={{ to: '/natta', label: 'Natta' }} tab="/natta" foot={useMarkSlip()}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Merkinger</h1>
        <div className={said === 'asking' ? 'lv-group' : marks.length ? 'heard' : undefined} role="status">
          {marks.length > 0 && 'Merkingene er hentet'}
          {said === 'asking' && <><p className="lv-muted">Henter merkingene</p><div className="lv-glass lv-row-waits" /></>}
          {said === 'silent' && <p className="lv-muted">Får ikke kontakt med Lammevakt.</p>}
          {typeof said !== 'string' && !said.length && <p className="lv-muted">Trykk «Lam født nå» på Fjøset, så kommer merket her.</p>}
        </div>
        {said === 'silent' && <Retry ask={ask} onGone={toTitle} />}
        {groupBy(marks, dateInNorway).map((ofDate) => (
          <section className="lv-group" key={ofDate[0].id}>
            <h2 className="lv-h3">{dateOf(ofDate[0].at)}</h2>
            <ol className="lv-glass lv-rows">
              {ofDate.map(({ id, kind, at, by }) => <li className="lv-row" key={id}><span><b>{SAID[kind]} {timeOf(at)}</b>{by && <small>{by}</small>}</span></li>)}
            </ol>
          </section>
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
