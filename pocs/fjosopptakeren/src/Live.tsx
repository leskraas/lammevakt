import type { ReactNode } from 'react'
import { reached, type Reached, type Sight } from './api'
import { toTitle } from './Frame'
import { isOld, Shot, tick } from './parts'
import { Retry, useGoingButton } from './Retry'
import { clockTime, clockTimeWithSeconds } from './times'
import { useNewest } from './useNewest'
import { useSight } from './useSight'

/** By the receiver's reason: what stands on top, before the time, and what went wrong. */
const NOT_STORED: Record<string, [string, string]> = {
  'not a whole JPEG': ['Fila var ikke et helt bilde', 'Det kom en fil fra kameraet, men den var ikke et bilde, eller bare en del av et.'],
  'no data connection': ['Fila kom ikke fram', 'Kameraet prøvde å sende en fil, men den kom ikke fram til oss.'],
  'over 5 MB': ['Bildet var for stort', 'Det kom et bilde på over 5 MB. Så store bilder tar vi ikke imot.'],
  'could not be saved': ['Bildet ble ikke lagret', 'Det kom et bilde, men vi fikk ikke lagret det. Feilen er hos oss, ikke i kameraet.'],
  'more than 60 files in a minute': ['For mange bilder', 'Kameraet sendte mer enn 60 filer på ett minutt.'],
  'more than 5 uploads at once': ['For mange bilder', 'Kameraet sendte mer enn 5 filer på en gang.'],
}
const OTHER = ['Fila ble ikke lagret', 'Det kom en fil fra kameraet, men vi kunne ikke ta imot den.']

const NUMBERS = ['ingen', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti', 'elleve', 'tolv']
const PARTS: Partial<Record<Sight['outside'], string>> = { left: 'Venstre side', right: 'Høyre side', near: 'Den nærmeste delen', far: 'Den fjerneste delen' }

/** Claude's answer in our words: what it sees, and what is outside the picture when it says so. */
function sentences({ ewes, outside }: Sight): [string, string?] {
  if (ewes === 'unsure') return ['Jeg er usikker på hva jeg ser']
  const what = ewes === 0 ? 'Jeg ser ingen søyer i dette bildet' : `Jeg ser ${NUMBERS[ewes] ?? ewes} ${ewes === 1 ? 'søye' : 'søyer'}`
  return PARTS[outside] ? [what, `${PARTS[outside]} av bingen ser ut til å være utenfor bildet`] : [what]
}

type Last = { what: 'picture' | 'refused' | 'login'; at: number } | { what: 'file'; at: number; reason: string }

/** What happened last. A picture that came with its login is the last of the two. */
function lastOf({ picture, notStored, wrongPasswordAt, loggedInAt }: Reached): Last | null {
  const all: Last[] = []
  if (picture) all.push({ what: 'picture', at: picture.receivedAt })
  if (notStored) all.push({ what: 'file', ...notStored })
  if (wrongPasswordAt) all.push({ what: 'refused', at: wrongPasswordAt })
  if (loggedInAt) all.push({ what: 'login', at: loggedInAt })
  return all.reduce<Last | null>((a, b) => (a && a.at >= b.at ? a : b), null)
}

type Options = {
  /** What to look at while the camera has not logged in. */
  untilLogin?: ReactNode
  /** Also says what Claude sees in a picture that comes while the page is open. */
  sees?: boolean
}

/**
 * How far the camera has come, asked for as long as it is on the page. `shot`, and under the page's own heading `status`.
 * `isNew`: a picture has come while the page was open. `again` stands at the bottom when there is something to try again.
 */
export function useLive({ untilLogin, sees }: Options = {}) {
  const { picture, age, state, noAnswer, said, isRecent, openedAt, ask, now } = useNewest(reached)
  const time = (at: number) => clockTime(at, now() - at)

  const isNew = !!picture && picture.receivedAt >= openedAt // came while the page was open
  const { isLooking, sight, isRejected, reject } = useSight(sees && isNew && said?.mayLook ? picture : undefined)
  const seen = isOld({ age, state }) ? null : sight // «Jeg ser» is about now
  const [what, outside] = seen ? sentences(seen) : []

  const isKnown = isRecent && !noAnswer
  let heading: string, fact = '', wrong = ''
  const last = said && lastOf(said)
  if (noAnswer) heading = 'Får ikke kontakt med Lammevakt'
  else if (!said || !isRecent) heading = 'Henter status'
  else if (!last) heading = 'Kameraet har ikke logget inn ennå'
  else if (last.what === 'refused') {
    heading = `Feil passord ${time(last.at)}`
    wrong = 'Kameraet prøvde å logge inn, men passordet var feil.'
  } else if (last.what === 'file') {
    const [it, why] = NOT_STORED[last.reason] ?? OTHER
    heading = `${it} ${time(last.at)}`
    wrong = why
  } else if (last.what === 'login') {
    heading = `Kameraet har logget inn ${time(last.at)}`
    fact = said.picture ? 'Venter på et nytt bilde' : 'Venter på det første bildet'
  } else if (state === 'silent') { // answers come, and the picture they tell about does not
    heading = 'Får ikke hentet bildet'
    fact = `Kom ${clockTimeWithSeconds(last.at, now() - last.at)}`
  } else if (isNew) {
    heading = picture.isFirst ? 'Første bilde er kommet' : 'Nytt bilde er kommet'
    fact = `Kom ${clockTimeWithSeconds(picture.receivedAt, age)}`
  } else if (last.at >= openedAt) heading = 'Henter bildet'
  else {
    heading = `Siste bilde kom ${time(last.at)}`
    fact = 'Venter på et nytt bilde'
  }

  const hasSight = sees && isNew && said?.mayLook
  return {
    picture,
    isNew,
    shot: <Shot picture={picture} age={age} state={state === 'waiting' || !noAnswer && said && !said.picture ? 'waiting' : state} />,
    status: (
      <>
        <p className="lv-muted" role="status">{heading}.{fact && ` ${fact}.`}</p>
        {untilLogin && isKnown && !said?.loggedInAt && !said?.picture && <p className="lv-small">{untilLogin}</p>}
        {wrong && <p className="lv-wrong">{wrong}</p>}
        {sees && (
          <div className={hasSight ? 'lv-sees lv-has-sight' : 'lv-sees'}>
            <div role="status" id="sees">
              {isLooking && <p className="lv-muted">Ser etter dyr</p>}
              {what && <p className="lv-h2">{what}</p>}
              {outside && <p>{outside}</p>}
              {isRejected && <p>Se selv: Er hele bingen i bildet?</p>}
            </div>
            {seen && seen.ewes !== 'unsure' && <NotRight onTap={reject} />}
          </div>
        )}
        <ul className="lv-glass lv-rows">
          {/* A picture says that the camera has logged in, also when the receiver has started again and forgotten when. */}
          <Row isKnown={isKnown} done={!!(said?.loggedInAt || said?.picture)} time={said?.loggedInAt ? time(said.loggedInAt) : ''}>Kameraet har logget inn</Row>
          <Row isKnown={isKnown} done={!!said?.picture} time={said?.picture ? time(said.picture.receivedAt) : ''}>Bilde er kommet</Row>
        </ul>
      </>
    ),
    again: (noAnswer || (state === 'silent' && last?.what === 'picture')) && <Retry ask={ask} onGone={toTitle} />,
  }
}

const Row = ({ done, isKnown, time, children }: { done: boolean; isKnown: boolean; time: string; children: string }) => (
  <li className="lv-row">
    <span><b className={done ? undefined : 'lv-muted'}>{children}</b></span>
    <span className="lv-muted lv-small lv-when">{time}</span>
    <span role="img" aria-label={done ? 'Ferdig' : isKnown ? 'Ikke ennå' : 'Vet ikke'}>{done ? tick : <span className="lv-tick lv-not-yet" />}</span>
  </li>
)

const NotRight = ({ onTap }: { onTap: () => void }) => (
  <button className="lv-word" ref={useGoingButton(toTitle)} type="button" aria-describedby="sees" onClick={onTap}>Stemmer ikke</button>
)
