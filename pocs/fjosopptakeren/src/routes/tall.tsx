import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { week } from '../api'
import { chevronLeft, chevronRight } from '../icon'
import type { Day, Gap, Night, Numbers } from '../numbers'
import { Num } from '../parts'
import { Retry } from '../Retry'
import { dateOf, duration, HOUR, LIMIT, MINUTE, PATIENCE, timeOf } from '../times'

export const Route = createFileRoute('/tall')({ component: Page, head: () => ({ meta: [{ title: 'Tall for 7 dager' }] }) })

function Page() {
  const [said, setSaid] = useState<Numbers | 'asking' | 'silent' | null>('asking') // null: no picture ever
  const title = useRef<HTMLHeadingElement>(null)
  const question = useRef<AbortController>(null) // the last one asked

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

  const n = said && typeof said === 'object' ? said : null
  return (
    <main>
      <header className="lv-top">
        <Link to="/" className="lv-btn lv-bare lv-back">{chevronLeft}Fjøset</Link>
        {n && <span className="lv-muted lv-small">Regnet ut {timeOf(n.now)}</span>}
      </header>
      <div className="tall">
        <h1 className="lv-h1" ref={title} tabIndex={-1}>Tall for 7 dager</h1>
        {/* One element for both, so a screen reader hears the words change. */}
        {(said === 'asking' || said === 'silent') && <Headline role="status">{said === 'asking' ? 'Henter tallene' : 'Får ikke kontakt med Lammevakt'}</Headline>}
        {said === 'silent' && <Retry ask={ask} onGone={() => title.current?.focus()} />}
        {said === null && <><Headline>Venter på det første bildet</Headline><p className="lv-facts">Kameraet har ikke sendt noe ennå.</p></>}
        {n && <Week {...n} />}
      </div>
      {(n || said === null) && <Link to="/kamera" className="lv-btn lv-bare lv-way">Koble til kamera{chevronRight}</Link>}
    </main>
  )
}

const Headline = (row: { role?: 'status'; children: string }) => <div className="number-row" role={row.role}><h2 className="lv-h2">{row.children}</h2></div>

const Week = ({ days, nights, worst }: Numbers) => (
  <>
    {worst ? (
      <>
        <div className="number-row"><Num ms={worst.gap.to - worst.gap.from} words="største hull om natta" over={!!tone(worst.gap)} /></div>
        <p className="lv-facts">
          <span>
            Natt til {nightName(worst)}{worst.startedAt && ` (startet ${timeOf(worst.startedAt)})`},{' '}
            {worst.wholeNight ? 'hele natta' : `fra ${timeOf(worst.gap.from)}`}{worst.gap.goingOn && ', pågår'}
          </span>
          <span className="lv-muted">Grense 10 min</span>
        </p>
      </>
    ) : <Headline>Ingen natt er målt ennå</Headline>}

    <h2 className="lv-h3">Dag for dag</h2>
    <p className="lv-muted lv-small note">Data er bare bildene, ikke alt kameraet bruker.</p>
    <ul className="lv-list">
      <li className="lv-heads" aria-hidden="true">
        <div className="lv-line"><span>Dag</span><span>Største hull</span></div>
        <div className="lv-four"><span>Bilder<br />i{S}timen</span><span>Snitt<br />mellom</span><span>Snitt<br />størrelse</span><span>Data</span></div>
      </li>
      {days.map((day) => <DayRow key={day.start} {...day} />)}
    </ul>

    {worst && (
      <>
        <h2 className="lv-h3">Natt for natt</h2>
        <p className="lv-muted lv-small note">Bare tida mellom 22 og 06 teller.</p>
        <ul className="lv-list">
          <li className="lv-heads lv-line" aria-hidden="true"><span>Natt til</span><span>Største hull</span></li>
          {nights.map((night) => (
            <Row key={night.morning} name={nightName(night).replace(/^i/, 'I')} labels={[night.goingOn && 'ikke ferdig', started(night)]} tone={tone(night.gap)}>
              {night.wholeNight ? <><b>{length(night.gap)}</b> hele natta</> : <GapText gap={night.gap} />}
            </Row>
          ))}
        </ul>
      </>
    )}
  </>
)

function DayRow(day: Day) {
  const { isToday, silence } = day
  const row = { name: isToday ? 'I dag' : dateOf(day.start), labels: [isToday && 'ikke ferdig', started(day)] }
  if (!day.measured) {
    if (!silence) return <Row {...row} tone="lv-muted">{day.beforeFirst ? 'Før første bilde' : 'Ingen bilder'}</Row>
    return <Row {...row} tone={tone(silence) ?? 'lv-muted'}>Ingen bilder <span className="nowrap">siden {dateOf(silence.from)} {timeOf(silence.from)}</span></Row>
  }
  const { perHour, between, size, bytes, gap } = day.measured
  const four = [
    ['Bilder i timen', perHour === null ? <span className="lv-muted">for tidlig</span> : plain(perHour)],
    ['Snitt mellom', between === null ? <span className="lv-muted">ett bilde</span> : interval(between)],
    ['Snitt størrelse', size < 999_500 ? `${plain(size / 1e3)}${S}kB` : megabytes(size)],
    ['Data', megabytes(bytes)],
  ] as const
  return (
    <Row {...row} tone={tone(gap)} below={<dl className="lv-four">{four.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}>
      <GapText gap={gap} day={gap.from < day.start ? `${dateOf(gap.from)} ` : ''} />
    </Row>
  )
}

const Row = ({ name, labels, tone, children, below }: { name: string; labels: (string | false | null)[]; tone?: string; children: ReactNode; below?: ReactNode }) => (
  <li className="lv-day">
    <div className="lv-line">
      <h3>{name}{labels.map((label) => label && <small key={label}> {label}</small>)}</h3>
      <p className={tone}>{children}</p>
    </div>
    {below}
  </li>
)

const GapText = ({ gap, day = '' }: { gap: Gap; day?: string }) => (
  <><b>{length(gap)}</b> <span className="nowrap">fra {day}{timeOf(gap.from)}{gap.goingOn && ','}</span>{gap.goingOn && ' pågår'}</>
)

const S = '\u00a0' // no break between a number and its unit
/** Amber: it goes on now and has passed the limit. */
const tone = (gap: Gap) => (gap.goingOn && gap.to - gap.from >= LIMIT ? 'lv-over' : undefined)
const length = (gap: Gap) => duration(gap.to - gap.from).flat().join(S)
const nightName = ({ is, morning }: Night) => (is === 'today' ? 'i dag' : is === 'tomorrow' ? 'i morgen' : dateOf(morning))
const started = ({ startedAt }: Day | Night) => startedAt !== null && `startet ${timeOf(startedAt)}`

const norwegian = (options: Intl.NumberFormatOptions) => new Intl.NumberFormat('nb-NO', options)
const [whole, twoDigits] = [norwegian({ maximumFractionDigits: 0 }), norwegian({ maximumSignificantDigits: 2 })]
const oneDecimal = norwegian({ minimumFractionDigits: 1, maximumFractionDigits: 1 })
const plain = (value: number) => (value >= 9.95 ? whole : twoDigits).format(value)
const megabytes = (bytes: number) => `${plain(bytes / 1e6)}${S}MB`
function interval(ms: number) {
  const [unit, name] = ms < 59.95 * 1000 ? [1000, 'sek'] : ms < 59.95 * MINUTE ? [MINUTE, 'min'] : [HOUR, 't']
  return `${oneDecimal.format(ms / unit)}${S}${name}`
}
