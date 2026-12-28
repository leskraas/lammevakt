import type { ReactNode } from 'react'
import type { Reading } from '../clock'
import { Frame } from '../Frame'
import { bellOff, chevronRight } from '../icon'
import { Limit } from '../Limit'
import { Chip, isOld, Marks, NoPicture, Num, Picture, PictureRoom, useThisPhone, type MarkKind, type State } from '../parts'
import { clockTime } from '../times'
import { Way } from '../way'

type Props = {
  /** The newest picture. `receivedAt` is needed once it can be old. */
  picture?: { src: string; alt: string; receivedAt?: number }
  /** How old the newest picture is. */
  age: number
  /** The strip of the last eight hours. */
  hours?: ReactNode
  /** What the page may say. */
  state?: State
  /** When the receiver last answered, for when it does no longer. */
  lastContact?: string
  /** The lambing under way. */
  lambing?: { name: string; lambs: number; clock: Reading }
  /** What was just stored, or waits to be. It stands where the lambing does. */
  slip?: ReactNode
  /** The one button for what is wrong. */
  action?: ReactNode
  /** This phone gets no alerts. */
  isDeaf?: boolean
  /** A tap would be lost. */
  off?: boolean
  onMark: (kind: MarkKind) => void
}

/** «Fjøset»: the newest picture, how old it is, and whether any were missing. */
export function Barn({ picture, age, hours, state = 'seeing', lastContact, lambing, slip, action, isDeaf, off, onMark }: Props) {
  const strip = slip ?? (lambing ? <LambingRow {...lambing} /> : action)
  const deaf = isDeaf && <DeafRow />
  const came = picture?.receivedAt !== undefined ? clockTime(picture.receivedAt, age) : undefined
  return (
    <Frame
      title="Fjøset"
      right={<Chip state={state} age={age} />}
      behind={picture?.src}
      tab="/"
      hasStrip
      foot={<>
        {strip ?? deaf}
        {strip && isDeaf && <DeafRow only="narrow" />}
        <Marks lambs={lambing?.lambs} off={off} onMark={onMark} />
      </>}
    >
      {picture ? <Picture {...picture} old={isOld({ age, state }) ? came : undefined} />
        : state === 'fetching' ? <PictureRoom /> : <NoPicture>{state === 'waiting' && <p>Ingen bilder ennå</p>}</NoPicture>}
      <div className="lv-body">
        {state === 'fetching' && <><h2 className="lv-h2 lv-num-room">Henter siste bilde</h2>{hours}</>}
        {state === 'silent' && <><h2 className="lv-say">Får ikke kontakt med Lammevakt.</h2><p className="lv-muted">{lastContact && `Sist kontakt ${lastContact}. `}Ingen varsler kommer fram så lenge det varer.</p></>}
        {state === 'waiting' && <><h2 className="lv-say">Kameraet er ikke koblet til.</h2><p className="lv-muted">Det tar noen minutter i fjøset, med kameraet på.</p></>}
        {state === 'seeing' && <><Num ms={age} words="siden siste bilde" />{hours}</>}
        {state === 'blind' && <><Num ms={age} words="uten bilder" over /><p className="lv-pair"><span>Siste bilde {came}</span><span className="lv-muted">Grense 10 min</span></p>{hours}</>}
        {strip && isDeaf && <DeafRow only="wide" />}
      </div>
    </Frame>
  )
}

const LambingRow = ({ name, clock }: { name: string; clock: Reading }) => (
  <Way className="lv-slip" to="/lamming">
    <span className={clock.past ? 'lv-over' : undefined}>{name}: {clock.minutes} min {clock.words}<Limit {...clock} thin /></span>
    {chevronRight}
  </Way>
)

/** Beside another strip it goes last in the body, or with text at 200 % under the marks, where nothing can move them (styles.css). */
function DeafRow({ only }: { only?: 'wide' | 'narrow' }) {
  const phone = useThisPhone()
  return <Way className={`lv-slip ${only ? `lv-only-${only}` : ''}`} to="/varsler">{bellOff}<span className="lv-wide">{phone[0].toUpperCase() + phone.slice(1)} får ingen varsler</span><span>Slå på</span></Way>
}
