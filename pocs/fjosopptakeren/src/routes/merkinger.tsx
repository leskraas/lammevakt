import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { allMarks, type Mark } from '../api'
import { chevronLeft } from '../icon'
import { WORDS } from '../MarkButtons'
import { marksAnswered } from '../marks'
import { Retry } from '../Retry'
import { dateOf, inNorway, PATIENCE, timeOf } from '../times'

export const Route = createFileRoute('/merkinger')({ component: Marks, head: () => ({ meta: [{ title: 'Merkinger, Fjøset' }] }) })

/** Asks when it is opened and never again by itself, since a new row would move the others. A mark on its way is waited for, or it would be missing. */
function Marks() {
  const [said, setSaid] = useState<Mark[] | 'asking' | 'silent'>('asking')
  const title = useRef<HTMLHeadingElement>(null)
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
    <main>
      <header className="lv-top">
        <Link to="/" className="lv-btn lv-bare lv-back">{chevronLeft}Fjøset</Link>
      </header>
      <div className="marked">
        <h1 className="lv-h1" ref={title} tabIndex={-1}>Merkinger</h1>
        <div role="status">
          {said === 'asking' && <h2 className="lv-h2">Henter merkingene</h2>}
          {said === 'silent' && <h2 className="lv-h2">Får ikke kontakt med Lammevakt</h2>}
          {typeof said !== 'string' && !said.length && (
            <>
              <h2 className="lv-h2">Ingen merkinger ennå</h2>
              <p className="lv-facts">«Lam født nå» og «Måtte hjelpe» på Fjøset kommer hit.</p>
            </>
          )}
        </div>
        {said === 'silent' && <Retry ask={ask} onGone={() => title.current?.focus()} />}
        {byDate(marks).map((ofDate) => (
          <section className="day" key={ofDate[0].id}>
            <h2 className="lv-h2">{dateOf(ofDate[0].at)}</h2>
            <ol className="lv-list">
              {ofDate.map((mark) => (
                <li className="lv-markrow" key={mark.id}>
                  {WORDS[mark.kind].icon}
                  <span>{WORDS[mark.kind].said} {timeOf(mark.at)}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  )
}

/** The dates in the order they come. The same date in another year is another one. */
function byDate(marks: Mark[]) {
  const dates = new Map<string, Mark[]>()
  for (const mark of marks) {
    const { year, month, day } = inNorway(mark.at)
    const date = `${year} ${month} ${day}`
    dates.set(date, [...(dates.get(date) ?? []), mark])
  }
  return [...dates.values()]
}
