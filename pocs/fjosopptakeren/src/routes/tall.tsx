import { createFileRoute, useHydrated } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { week } from '../api'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import type { Day } from '../numbers'
import { Retry } from '../Retry'
import { clockTime, dateOf, duration, HOUR, LIMIT, PATIENCE, timeOf } from '../times'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/tall')({ component: Page, head: () => ({ meta: [{ title: 'Tall for 7 dager, Lammevakt' }] }) })

function Page() {
  const [said, setSaid] = useState<Day[] | 'asking' | 'silent' | null>('asking') // null: no picture ever
  const question = useRef<AbortController>(null) // the last one asked
  const isHydrated = useHydrated()

  async function ask() {
    question.current?.abort() // so they never pile up on a slow line
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), 2 * PATIENCE) // the week is the heaviest question, and the app gives the receiver half of it
    const answer = await week({ signal: mine.signal }).catch(() => 'silent' as const)
    clearTimeout(limit)
    if (mine === question.current) setSaid(answer) // old numbers never stand as new
  }
  useEffect(() => {
    function wake() {
      if (document.hidden) return
      setSaid((was) => (was === 'silent' ? 'asking' : was)) // that no answer came before the phone slept says nothing about now
      ask()
    }
    ask()
    document.addEventListener('visibilitychange', wake)
    return () => {
      question.current?.abort()
      question.current = null
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  const days = said && typeof said === 'object' ? said : null
  return (
    <Frame back={{ to: '/kameraet', label: 'Kameraet' }} tab="/garden" foot={useMarkSlip()}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Tall for 7 dager</h1>
        {(days || said === 'asking') && (
          <table className="lv-glass lv-table" role="table">{/* the roles by name: at 195 px the rows are blocks, and a browser may then forget that it is a table */}
            <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Dag</th><th role="columnheader" scope="col">Bilder</th><th role="columnheader" scope="col">Største hull</th></tr></thead>
            <tbody role="rowgroup">
              {days ? days.map((day) => <Row key={day.start} {...day} />) : [0, 1, 2, 3, 4, 5, 6].map((back) => (
                // By the phone's own clock, and only until the numbers come.
                <tr role="row" key={back}><th role="rowheader" scope="row">{back ? isHydrated && dateOf(Date.now() - back * 24 * HOUR) : 'I dag'}</th><td role="cell" data-name="Bilder"><i className="lv-bar" /></td><td role="cell" data-name="Største hull"><i className="lv-bar" /></td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="lv-muted lv-small" role="status">
          {said === 'asking' ? 'Henter tallene' : said === 'silent' ? 'Får ikke kontakt med Lammevakt.' : said ? 'Et hull er tida mellom to bilder.' : 'Ingen bilder ennå. Kameraet har ikke sendt noe.'}
        </p>
        {said === 'silent' && <Retry ask={ask} onGone={toTitle} />}
      </div>
    </Frame>
  )
}

const whole = new Intl.NumberFormat('nb-NO')

/** A gap over 10 minutes has its start. Amber: it goes on now and has passed the limit. */
function Row({ start, isToday, beforeFirst, pictures, gap }: Day) {
  const long = gap && gap.to - gap.from
  const isLong = !!long && long >= LIMIT
  return (
    <tr role="row">
      <th role="rowheader" scope="row">{isToday ? 'I dag' : dateOf(start)}</th>
      <td role="cell" data-name="Bilder">{beforeFirst ? '–' : whole.format(pictures)}</td>
      <td role="cell" data-name="Største hull" className={isLong && gap.goingOn ? 'lv-over' : undefined}>
        {gap && long !== null ? <><span className="lv-whole-words">{duration(long).flat().join('\u00a0')}{isLong && ','}</span>{isLong && <> <span className="lv-whole-words">{gap.from < start ? clockTime(gap.from, Infinity) : timeOf(gap.from)}{gap.goingOn && '–nå'}</span></>}</>
          : <span className="lv-muted">{beforeFirst ? 'før første bilde' : 'hele dagen'}</span>}
      </td>
    </tr>
  )
}
