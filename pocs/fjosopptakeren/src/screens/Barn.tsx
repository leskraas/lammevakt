import type { ReactNode } from 'react'
import type { Reading } from '../clock'
import { Frame } from '../Frame'
import { bellOff, chevronRight } from '../icon'
import { Limit } from '../Limit'
import { Chip, NoContact, NoPicture, Num, Picture, PictureWaits } from '../parts'
import type { Status } from '../status'
import { Way } from '../way'

/** Pictures come, and nobody can look for lambs in them. `for`: how long, in ms. `until`: when it is looked again, when that is known. */
export type NotLooking = { why: 'no answer' | 'unclear' | 'limit'; for: number; since: string; until?: string }
const WHY = {
  'no answer': 'Bildene kommer, men det som ser etter lam, svarer ikke.',
  unclear: 'Bildene kommer, men det går ikke å se om det er lam i dem.',
  limit: 'Dagens grense for kostnad er nådd. Bildene kommer som før.',
}
/** How long without looking gives an alert, in minutes. */
const LIMIT = 10
const NotLookingCard = ({ why, for: ms, since, until }: NotLooking) => (
  <div className="lv-glass" role="status">
    {why === 'limit' ? <p><b>Leter ikke etter lam nå</b></p> : <Num minutes={Math.floor(ms / 60_000)} hours words="uten å lete etter lam" over={ms >= LIMIT * 60_000} />}
    <p className="lv-facts"><span>Siden {since}</span><span className="lv-muted">{why === 'limit' ? until && `Igjen fra ${until}` : `Grense ${LIMIT} min`}</span></p>
    <p className="lv-muted lv-small lv-after">{WHY[why]}</p>
  </div>
)

type Props = {
  status: Status
  /** The newest picture. `copy` is what lies behind the page; without it the picture itself does. */
  picture?: { src: string; alt: string; old?: string; copy?: string; ratio?: number }
  /** The strip of the last eight hours. */
  hours: ReactNode
  /** It stands in the strip's place while pictures come. */
  notLooking?: NotLooking
  /** The lambing under way. */
  lambing?: { id: number; name: string; clock?: Reading }
  /** What was just stored, or waits to be. It takes the place above the marks from all else. */
  slip?: ReactNode
  /** «Prøv igjen», for when there is no answer. */
  again?: ReactNode
  /** What this is called when it gets no alerts. */
  noAlertsOn?: 'telefonen' | 'PC-en'
  /** It has them on, but the receiver sends none. */
  isOn?: boolean
  marks: ReactNode
  /** «Skriv eller si det», last in the header. */
  tell?: ReactNode
}

/** «Fjøset»: the newest picture, how old it is, and whether any were missing. */
export function Barn({ status, picture, hours, notLooking, lambing, slip, again, noAlertsOn, isOn, marks, tell }: Props) {
  const { state } = status
  const isEmpty = state === 'empty'
  const alertsOff = noAlertsOn && <Way className="lv-slip" to="/varsler">{bellOff}<p>{noAlertsOn === 'PC-en' ? 'Denne PC-en' : 'Denne telefonen'} får ingen varsler</p><span className="lv-word">{isOn ? 'Se hvorfor' : 'Slå på'}</span></Way>
  const next = slip ?? (lambing ? <LambingRow {...lambing} />
    : state === 'silent' ? again
    : state === 'gone' ? <Way className="lv-btn" to="/kameraet">Sjekk kameraet</Way>
    : isEmpty ? <Way className="lv-btn lv-main" to="/kamera">Koble til kameraet</Way>
    : undefined)
  return (
    <Frame title="Fjøset" right={tell ? <div className="he-right"><Chip state={state} past={state === 'gone' && status.past} />{tell}</div> : <Chip state={state} past={state === 'gone' && status.past} />} behind={picture?.copy ?? picture?.src} dim={!!picture?.old} tab="/" foot={<>{next ?? alertsOff}{marks}</>}>
      {isEmpty ? <NoPicture>Ingen bilder ennå</NoPicture> : picture ? <Picture {...picture} /> : state === 'fetching' ? <PictureWaits>Henter siste bilde</PictureWaits> : <NoPicture />}
      <div className="lv-body">
        {state === 'fetching' && <p className="lv-num-waits" role="status">{picture && 'Henter siste bilde'}</p>}
        {state === 'seeing' && <Num ms={status.age} words="siden siste bilde" />}
        {state === 'gone' && (
          <div>
            <Num ms={status.age} words="uten bilder" over={status.past} />
            <p className="lv-facts"><span>Siste bilde {status.since}</span><span className="lv-muted">{`Grense ${status.limit} min`}</span></p>
          </div>
        )}
        {state === 'silent' && <NoContact last={status.last} />}
        {isEmpty && <div><h2 className="lv-say">Kameraet er ikke koblet til.</h2><p className="lv-muted lv-after">Det tar noen minutter i fjøset, med kameraet på.</p></div>}
        {state !== 'silent' && !isEmpty && (state === 'seeing' && notLooking ? <NotLookingCard {...notLooking} /> : hours)}
        {next && alertsOff}
      </div>
    </Frame>
  )
}

/** One lambing under way: its name, its clock and how close the limit is. */
export const LambingRow = ({ id, name, clock }: { id: number; name: string; clock?: Reading }) => (
  <Way className="lv-slip" to={`/lamming/${id}`}>
    {clock ? <span className={clock.past ? 'lv-over' : undefined}>{name}: {clock.long.replaceAll(' ', '\u00a0')} {clock.words}<Limit {...clock} thin /></span> : <span>{name}</span>}
    {chevronRight}
  </Way>
)
