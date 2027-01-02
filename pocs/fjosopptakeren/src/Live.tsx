import { useEffect, useRef, type ReactNode } from 'react'
import { reached, type Reached, type Sight } from './api'
import { LIGHT, shine } from './EdgeLight'
import { Frame } from './Frame'
import { useMarkSlip } from './MarkButtons'
import { NoPicture, Picture, PictureWaits, tick } from './parts'
import { Retry, useGoingButton } from './Retry'
import { shownOf } from './status'
import { clockTime, clockTimeWithSeconds } from './times'
import { useNewest } from './useNewest'
import { useSight } from './useSight'
import type { Page } from './way'
import { Words } from './Words'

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

type Props = {
  back: { to: Page; label: string }
  /** Last in the header. */
  right?: ReactNode
  /** The heading, and what stands before how far the camera has come. */
  head: ReactNode
  /** What stays at the bottom, told whether a new picture has come. */
  foot: (isNew: boolean) => ReactNode
  /** What to look at while the camera has not logged in. */
  untilLogin?: ReactNode
  /** Takes the focus from a button that goes. */
  onGone: () => void
  /** Only on «Koble til kamera»: a new picture takes over the page, with what Claude sees in it. */
  looks?: boolean
}

/** A page that says how far the camera has come, and asks for as long as it is open. */
export function Live({ back, right, head, foot, untilLogin, onGone, looks }: Props) {
  const seenNow = useNewest(reached)
  const { picture, age, state, noAnswer, said, isRecent, openedAt, ask, now } = seenNow
  const slip = useMarkSlip()
  const shown = shownOf(seenNow)
  const time = (at: number) => clockTime(at, now() - at)

  const isNew = !!picture && picture.receivedAt >= openedAt // came while the page was open
  const { isLooking, sight, isRejected, reject } = useSight(looks && isNew && said?.mayLook ? picture : undefined)
  const seen = shown?.old ? null : sight // «Jeg ser» is about now
  const [sees, outside] = seen ? sentences(seen) : []

  // The light is for the first one only: another comes every few seconds.
  useEffect(() => { if (isNew) shine(looks && said?.mayLook ? LIGHT.looking : LIGHT.firstPicture) }, [isNew])
  const hasCome = looks && isNew && state === 'seeing', words = sees ? 'sees' : 'come'
  const answered = useRef(new Set<string>()) // each of the two sentences comes word by word once
  const isSaid = answered.current.has(words)
  useEffect(() => { if (hasCome) answered.current.add(words) }, [hasCome, words])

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
    const [what, why] = NOT_STORED[last.reason] ?? OTHER
    heading = `${what} ${time(last.at)}`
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

  if (hasCome) {
    const title = `${sees ?? heading}.`, { ewes } = seen ?? {}
    return (
      <Frame back={back} right={right} behind={shown?.copy} dim={!!shown?.old} foot={<>{slip}{foot(isNew)}</>}>
        {shown && <Picture {...shown} />}
        <div className="lv-body">
          <h1 className="lv-say" tabIndex={-1} id="sees"><Words key={words} isStill={isSaid}>{title}</Words></h1>
          <p className="heard" role="status">{title}</p>
          <p className="lv-muted" role="status">{outside ? `${outside}. ` : isLooking ? 'Ser etter dyr. ' : isRejected ? 'Se selv. ' : ''}Ser du hele bingen?</p>
          <ul className="lv-glass lv-rows">
            <li className="lv-row"><span><b>{picture.isFirst ? 'Første bilde' : 'Nytt bilde'}</b><small>{clockTimeWithSeconds(picture.receivedAt, age)}{typeof ewes === 'number' && ewes > 0 && `, med ${ewes === 1 ? 'ett' : NUMBERS[ewes] ?? ewes} dyr`}</small></span>{tick}</li>
          </ul>
          {seen && seen.ewes !== 'unsure' && <NotRight onTap={reject} onGone={onGone} />}
        </div>
      </Frame>
    )
  }
  return (
    <Frame back={back} right={right} behind={shown?.copy} dim={!!shown?.old} foot={<>{slip}{foot(isNew)}</>}>
      {shown ? <Picture {...shown} /> : state === 'waiting' ? <NoPicture>Ingen bilder ennå</NoPicture> : state === 'silent' ? <NoPicture /> : <PictureWaits />}
      <div className="lv-body">
        {head}
        <div className="lv-far">
          <p role="status"><b>{heading}.</b>{fact && <span className="lv-muted"> {fact}.</span>}</p>
          {untilLogin && isKnown && !said?.loggedInAt && !said?.picture && <p className="lv-muted">{untilLogin}</p>}
        </div>
        {wrong && <p className="lv-later">{wrong}</p>}
        {(noAnswer || (state === 'silent' && last?.what === 'picture')) && <Retry ask={ask} onGone={onGone} />}
        <ul className="lv-glass lv-rows">
          {/* A picture says that the camera has logged in, also when the receiver has started again and forgotten when. */}
          <Row isKnown={isKnown} done={!!(said?.loggedInAt || said?.picture)} time={said?.loggedInAt ? time(said.loggedInAt) : ''}>Kameraet har logget inn</Row>
          <Row isKnown={isKnown} done={!!said?.picture} time={said?.picture ? time(said.picture.receivedAt) : ''}>Bilde er kommet</Row>
        </ul>
      </div>
    </Frame>
  )
}

const Row = ({ done, isKnown, time, children }: { done: boolean; isKnown: boolean; time: string; children: string }) => (
  <li className="lv-row">
    <span className={done ? undefined : 'lv-muted'}>{done ? <b>{children}</b> : children}{time && <small>{time}</small>}</span>
    <span role="img" aria-label={done ? 'Ferdig' : isKnown ? 'Ikke ennå' : 'Vet ikke'}>{done ? tick : <span className="lv-ring" />}</span>
  </li>
)

const NotRight = ({ onTap, onGone }: { onTap: () => void; onGone: () => void }) => (
  <button className="lv-btn lv-bare" ref={useGoingButton(onGone)} type="button" aria-describedby="sees" onClick={onTap}>Stemmer ikke</button>
)
