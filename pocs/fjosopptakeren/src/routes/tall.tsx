import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { week } from '../api'
import { Frame, toTitle } from '../Frame'
import { cameFrom } from '../moves'
import type { Day, Gap } from '../numbers'
import { Retry } from '../Retry'
import { dateOf, duration, HOUR, LIMIT, PATIENCE, timeOf } from '../times'
import { useAnswer } from '../useAnswer'
import { Way } from '../way'

export const Route = createFileRoute('/tall')({ component: Page, head: () => ({ meta: [{ title: 'Tall for 7 dager, Lammevakt' }] }) })

function Page() {
  const [isOfCamera] = useState(() => cameFrom() === '/kameraet') // both «Natta» and «Kameraet» lead here
  const { answer: week_, silent, ask } = useAnswer((signal) => week({ signal }), { patience: 2 * PATIENCE, onWake: true }) // the week is the heaviest question, and the app gives the receiver half of it
  const isEmpty = week_ === null // no picture ever
  return (
    <Frame back={isOfCamera ? { to: '/kameraet', label: 'Kameraet' } : { to: '/natta', label: 'Natta' }} tab={isOfCamera ? '/garden' : '/natta'}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Tall for 7 dager</h1>
        {!silent && !isEmpty && (
          <div className="lv-glass">
            <table className="lv-week" role="table" aria-busy={!week_ || undefined}>
              <thead role="rowgroup"><tr role="row"><th role="columnheader">Dag</th><th role="columnheader">Bilder</th><th role="columnheader">Største hull</th></tr></thead>
              <tbody role="rowgroup">{week_ ? week_.days.map((day) => <DayRow key={day.start} {...day} />) : <Rooms />}</tbody>
            </table>
          </div>
        )}
        <p role="status" className={silent || isEmpty ? undefined : 'lv-muted lv-small'}>
          {silent ? 'Får ikke kontakt med Lammevakt' : isEmpty ? 'Ingen bilder ennå. Kameraet er ikke koblet til.' : week_ ? 'Et hull er tida mellom to bilder.' : 'Henter tallene'}
        </p>
        {silent && <Retry ask={ask} onGone={toTitle} />}
        {isEmpty && <Way className="lv-btn lv-main" to="/kamera">Koble til kameraet</Way>}
      </div>
    </Frame>
  )
}

const S = '\u00a0' // no break between a number and its unit
const whole = new Intl.NumberFormat('nb-NO')

const DayRow = ({ start, isToday, count, gap }: Day) => (
  <tr role="row">
    <th role="rowheader" scope="row">{isToday ? 'I dag' : dateOf(start)}</th>
    {count === null ? <td role="cell" colSpan={2} className="lv-muted">Før første bilde</td> : <>
      <td role="cell"><span className="lv-of" aria-hidden="true">Bilder </span>{whole.format(count)}</td>
      <td role="cell" className={gap?.goingOn && gap.to - gap.from >= LIMIT ? 'lv-over' : undefined}><span className="lv-of" aria-hidden="true">Største hull </span>{gap && <GapText gap={gap} dayStart={start} />}</td>
    </>}
  </tr>
)

/** «2 t 41 min, 23:10»: how long, and from when it is over the limit. With its date when it began another day. */
function GapText({ gap: { from, to, goingOn }, dayStart }: { gap: Gap; dayStart: number }) {
  const long = duration(to - from).flat().join(S)
  if (to - from < LIMIT) return long
  return <>{long}, <span className="lv-whole">{from < dayStart ? `${dateOf(from)}${S}` : ''}{timeOf(from)}{goingOn && '–nå'}</span></>
}

/** The days stand at once, by the phone's own clock, and their numbers when they come. */
const Rooms = () => [0, 1, 2, 3, 4, 5, 6].map((back) => (
  <tr role="row" key={back}>
    <th role="rowheader" scope="row" suppressHydrationWarning>{back ? dateOf(Date.now() - back * 24 * HOUR) : 'I dag'}</th>
    <td role="cell"><i className="lv-bar" /></td>
    <td role="cell"><i className="lv-bar" /></td>
  </tr>
))
