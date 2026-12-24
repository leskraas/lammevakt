import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef } from 'react'
import { reached, type Reached } from '../api'
import { check, chevronLeft } from '../icon'
import { Shot } from '../parts'
import { Retry } from '../Retry'
import { clockTime, clockTimeWithSeconds } from '../times'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/kamera')({ component: Page, head: () => ({ meta: [{ title: 'Koble til kamera' }] }) })

/** By the receiver's reason: what stands on top, before the time, and what went wrong. */
const NOT_STORED: Record<string, [string, string]> = {
  'not a whole JPEG': ['Fila var ikke et bilde', 'Det kom en fil fra kameraet, men den var ikke et helt bilde.'],
  'over 5 MB': ['Bildet var for stort', 'Det kom et bilde på over 5 MB. Så store bilder tar vi ikke imot.'],
  'could not be saved': ['Bildet ble ikke lagret', 'Det kom et bilde, men vi fikk ikke lagret det. Feilen er hos oss, ikke i kameraet.'],
  'more than 60 files in a minute': ['For mange bilder', 'Kameraet sendte mer enn 60 filer på ett minutt.'],
  'more than 5 uploads at once': ['For mange bilder', 'Kameraet sendte mer enn 5 filer på en gang.'],
}
const OTHER = ['Fila ble ikke lagret', 'Det kom en fil fra kameraet, men vi kunne ikke ta imot den.']

/** What happened last. A picture that came with its login is the last of the two. */
function lastOf({ picture, notStored, wrongPasswordAt, loggedInAt }: Reached) {
  const all = [
    { what: 'picture', at: picture?.receivedAt ?? 0 }, { what: 'file', at: notStored?.at ?? 0 },
    { what: 'refused', at: wrongPasswordAt ?? 0 }, { what: 'login', at: loggedInAt ?? 0 },
  ] as const
  const last = all.reduce((a, b) => (b.at > a.at ? b : a))
  return last.at ? last : null
}

function Page() {
  const { picture, age, state, said, isRecent, openedAt, isFirst, ask, now } = useNewest(reached)
  const title = useRef<HTMLHeadingElement>(null)
  const time = (at: number) => clockTime(at, now() - at)

  const isKnown = isRecent && state !== 'silent'
  let heading: string, fact = '', wrong = ''
  const last = said && lastOf(said)
  if (state === 'silent') heading = 'Får ikke kontakt med Lammevakt'
  else if (!said || !isRecent) heading = 'Henter status'
  else if (!last) heading = 'Kameraet har ikke logget inn ennå'
  else if (last.what === 'refused') {
    heading = `Feil passord ${time(last.at)}`
    wrong = 'Kameraet prøvde å logge inn, men passordet var feil.'
  } else if (last.what === 'file') {
    const [what, why] = NOT_STORED[said.notStored!.reason] ?? OTHER
    heading = `${what} ${time(last.at)}`
    wrong = why
  } else if (last.what === 'login') {
    heading = `Kameraet har logget inn ${time(last.at)}`
    fact = said.picture ? 'Venter på et nytt bilde' : 'Venter på det første bildet'
  } else if (picture && picture.receivedAt >= openedAt) {
    heading = isFirst ? 'Første bilde er kommet' : 'Nytt bilde er kommet'
    fact = `Kom ${clockTimeWithSeconds(picture.receivedAt, age)}`
  } else if (last.at >= openedAt) heading = 'Henter bildet'
  else {
    heading = `Siste bilde kom ${time(last.at)}`
    fact = 'Venter på et nytt bilde'
  }

  return (
    <main>
      <header className="lv-top">
        <Link to="/" className="lv-btn lv-bare lv-back">{chevronLeft}Fjøset</Link>
      </header>
      <h1 className="lv-h1 setup-title" ref={title} tabIndex={-1}>Koble til kamera</h1>
      <Shot picture={picture} age={age} state={state} />
      <div className="setup">
        <div className="where">
          <div role="status"><h2 className="lv-h2">{heading}</h2></div>
          <p className="lv-facts">{fact}</p>
        </div>
        <ul className="lv-list">
          {/* A picture says that the camera has logged in, also when the receiver has started again and forgotten when. */}
          <Row isKnown={isKnown} done={!!(said?.loggedInAt || said?.picture)} time={said?.loggedInAt && time(said.loggedInAt)}>Kameraet har logget inn</Row>
          <Row isKnown={isKnown} done={!!said?.picture} time={said?.picture && time(said.picture.receivedAt)}>Bilde er kommet</Row>
        </ul>
        {wrong && <p className="wrong">{wrong}</p>}
        {state === 'silent' && <Retry ask={ask} onGone={() => title.current?.focus()} />}
      </div>
    </main>
  )
}

const Row = ({ done, isKnown, time, children }: { done: boolean; isKnown: boolean; time?: string | 0 | null; children: string }) => (
  <li className={done ? 'row done' : 'row'}>
    <span className="ring" role="img" aria-label={done ? 'Ferdig' : isKnown ? 'Ikke ennå' : 'Vet ikke'}>{done && check}</span>
    <span>{children}</span>
    <span className="row-time">{time}</span>
  </li>
)
