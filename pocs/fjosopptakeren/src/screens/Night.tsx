import { useState, type ReactNode } from 'react'
import { Frame } from '../Frame'
import { chevronRight, play } from '../icon'
import { nightOf, type Happened, type Night as Told, type Note } from '../night'
import { NoPicture, Picture, PictureWaits } from '../parts'
import { dateOf, inNorway, LIMIT, timeOf } from '../times'
import { Way, type Page } from '../way'

type Gap = { from: number; to: number | null }
type Props = {
  now: number
  /** What the page shows on top: the last lamb of the night, else the newest picture. Missing while it is on its way, and null when there is none. */
  picture?: { src: string; alt: string; copy?: string; ratio?: number } | null
  /** There has never been any. */
  isEmpty?: boolean
  /** The gaps of the last day. Missing until they come. */
  gaps?: Gap[]
  /** What happened. Missing until it comes. */
  told?: Told
  /** What to say, and do, when it doesn't come: about the pictures, and about the lambs. */
  silent?: ReactNode
  untold?: ReactNode
  /** There are pictures enough for a film. */
  hasFilm: boolean
  /** The small picture of something that happened. */
  thumb: (happened: Happened) => ReactNode
  /** What a person says of a note, or null for «Angre». False when it is not stored. */
  onSay: (note: Note, isRight: boolean | null) => Promise<boolean>
  slip?: ReactNode
}

const NUMBERS = ['Ingen', 'Ett', 'To', 'Tre', 'Fire', 'Fem', 'Seks', 'Sju', 'Åtte', 'Ni', 'Ti', 'Elleve', 'Tolv']
/** Until then the page says good morning. */
const MORNING = 11

/** What the night came to. It never says that there was no lamb when nobody looked. */
function sumUp({ notes, happened, looked }: Told, now: number) {
  const { from, to, isOver } = nightOf(now)
  const inNight = ({ at }: { at: number }) => at >= from && at < to
  const lambs = happened.filter((one) => one.what === 'lamb' && inNight(one)).length
  const noted = notes.filter((note) => note.isRight !== false && inNight(note)), seen = noted.reduce((sum, { lambs }) => sum + lambs, 0)
  const fromNotes = noted.filter(({ isLogged }) => isLogged).reduce((sum, { lambs }) => sum + lambs, 0)
  const when = isOver ? 'i natt' : 'så langt i natt'
  if (seen && lambs <= fromNotes) return `Så ${seen === 1 ? 'et' : seen} lam ${when}.`
  if (lambs) return `${NUMBERS[lambs] ?? lambs} lam ${when}.`
  return `${looked ? 'Ingen nye lam sett' : 'Ingen lam logget'}${looked && isOver ? '' : ` ${when}`}.`
}

const WAY: { [What in Happened['what']]?: (happened: any) => Page } = {
  helped: ({ mark }) => `/merkinger/${mark}`,
  wrong: ({ key }) => `/natta/sett/${key}`,
}
const wayTo = (happened: Happened) => WAY[happened.what]?.(happened) ?? ('step' in happened ? `/fodsel/${happened.lambing}/${happened.step}` as Page : '/fodsler')

function factOf(happened: Happened, isNamed: boolean) {
  const { at, from } = happened
  if (happened.what === 'wrong') return 'Stemte ikke'
  if (happened.what === 'helped') return happened.by && `Merket av ${happened.by}`
  const how = from !== undefined && timeOf(from) !== timeOf(at) ? `Kom ${timeOf(from)}–${timeOf(at)}` : happened.isSeen ? 'Sett av Lammevakt' : happened.by && (happened.what === 'finished' ? happened.by : `Logget av ${happened.by}`)
  return [isNamed && happened.of, how].filter(Boolean).join('. ')
}

const spanOf = ({ from, to }: { from: number; to?: number | null }) => (to ? `${timeOf(from)}–${timeOf(to)}` : `fra ${timeOf(from)}`)
/** Where the night has nothing to go by: without pictures, and with pictures nobody looked in. */
function missing(gaps: Gap[], { blind, alerts }: Told, now: number) {
  const { from, to } = nightOf(now), mine = gaps.filter((gap) => (gap.to ?? now) > from && gap.from < Math.max(to, now) && (gap.to ?? now) - gap.from >= LIMIT)
  const covered = (one: { from: number; to?: number }) => mine.some((gap) => gap.from <= one.from + LIMIT / 2 && (gap.to ?? Infinity) >= (one.to ?? now) - LIMIT / 2)
  const unseen = blind.filter((one) => !covered(one))
  return [
    !mine.length ? 'Ingen hull over 10 min.' : mine.length < 3 ? [...mine].reverse().map((gap) => `Uten bilder ${spanOf(gap)}.`).join(' ') : `${mine.length} hull over 10 min.`,
    unseen.length === 1 ? `Lette ikke etter lam ${spanOf(unseen[0])}.` : unseen.length > 1 && `Kunne ikke lete etter lam ${unseen.length} ganger.`,
    alerts === 1 ? '1 varsel om lamminger.' : `${alerts || 'Ingen'} varsler om lamminger.`,
  ].filter(Boolean).join(' ')
}

/** How many notes stand on the page at first. */
const NOTES = 3

/** «Natta»: what the night came to, what Lammevakt noted in silence, and the ways to the film and to every picture. */
export function Night({ now, picture, isEmpty, gaps, told, silent, untold, hasFilm, thumb, onSay, slip }: Props) {
  const [isAll, setAll] = useState(false)
  const ways = (
    <div className="lv-two lv-equal">
      <Way className="lv-btn" to="/natta/bilder">Alle bildene</Way>
      <Way className="lv-btn" to="/merkinger">Merkinger</Way>
    </div>
  )
  if (silent) return <Frame title="Natta" tab="/natta" foot={slip}><NoPicture /><div className="lv-body">{silent}{ways}</div></Frame>
  const isMorning = told && nightOf(now).isOver && inNorway(now).hour < MORNING
  const notes = told?.notes ?? [], shown = isAll ? notes : notes.slice(0, NOTES)
  const isNamed = new Set(told?.happened.flatMap((one) => ('lambing' in one ? [one.lambing] : []))).size > 1
  return (
    <Frame title="Natta" right={now > 0 && <span className="lv-muted">{dateOf(now)}</span>} tab="/natta" behind={picture?.copy ?? picture?.src} foot={slip}>
      {isEmpty ? <NoPicture>Ingen bilder ennå</NoPicture> : picture ? <Picture {...picture} /> : picture === null ? <NoPicture /> : <PictureWaits />}
      <div className="lv-body lv-told">
        {untold ?? (told && gaps ? <h2 className="lv-say" role="status">{isMorning && <>God morgen.<br /></>}{sumUp(told, now)}</h2> : <p className="lv-say lv-muted" role="status">Henter natta</p>)}
        {hasFilm && <Way className="lv-btn lv-film" to="/natta/film">{play}{told && !nightOf(now).isOver ? 'Se natta så langt' : 'Se natta på 40 sek'}</Way>}
        {shown.map((note) => <NoteCard key={note.key} note={note} isOld={note.at < nightOf(now).from} onSay={onSay} />)}
        {notes.length > shown.length && <button className="lv-btn lv-bare" type="button" onClick={() => setAll(true)}>Vis {notes.length - shown.length} notater til</button>}
        {!!told?.happened.length && (
          <ul className="lv-glass lv-rows lv-times">
            {told.happened.map((one) => {
              const fact = factOf(one, isNamed)
              return <li key={`${one.what} ${'step' in one ? one.step : 'mark' in one ? one.mark : one.key}`}><Way className="lv-row" to={wayTo(one)}><time>{timeOf(one.at)}</time><span><b>{one.name}</b>{fact && <small>{fact}</small>}</span>{thumb(one)}</Way></li>
            })}
          </ul>
        )}
        {told && gaps && !isEmpty && <p className="lv-muted lv-small">{missing(gaps, told, now)}</p>}
        {ways}
      </div>
    </Frame>
  )
}

/** One silent note, and the question about it. The answer takes the place of the buttons. */
function NoteCard({ note, isOld, onSay }: { note: Note; isOld: boolean; onSay: Props['onSay'] }) {
  const { at, lambs, isRight, isLogged } = note
  const [busy, setBusy] = useState<{ to: boolean | null }>()
  const [failed, setFailed] = useState<{ to: boolean | null }>()
  async function say(to: boolean | null) {
    if (busy) return
    setBusy({ to })
    const isStored = await onSay(note, to)
    setFailed(isStored ? undefined : { to })
    setBusy(undefined)
  }
  const answer = isRight === undefined ? `Lammevakt øver, og noterer bare. ${lambs === 1 ? 'Var det et lam?' : `Var det ${lambs} lam?`}`
    : `Lammevakt øver, og noterer bare. Du svarte «${isRight ? 'Stemmer' : 'Stemmer ikke'}».${isLogged ? ' Lamminga står på Fødsler.' : ''}`
  return (
    <section className="lv-glass lv-silent">
      <h3><Way className="lv-to-pictures" to={`/natta/sett/${note.key}`}>Så {lambs === 1 ? 'et' : lambs} lam {isOld && `${dateOf(at)} `}{timeOf(at)}. Varslet ikke.{chevronRight}</Way></h3>
      <p className="lv-muted lv-small" role="status">{failed && !busy ? 'Svaret ditt er ikke lagret. Får ikke kontakt med Lammevakt.' : answer}</p>
      {failed ? <button className="lv-btn" type="button" aria-disabled={!!busy} onClick={() => say(failed.to)}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
        : isRight === undefined ? (
          <div className="lv-two lv-equal">
            <button className="lv-btn" type="button" aria-disabled={!!busy} onClick={() => say(false)}>{busy?.to === false ? 'Lagrer' : 'Stemmer ikke'}</button>
            <button className="lv-btn" type="button" aria-disabled={!!busy} onClick={() => say(true)}>{busy?.to ? 'Lagrer' : 'Stemmer'}</button>
          </div>
        ) : <button className="lv-word lv-take-back" type="button" aria-busy={!!busy} onClick={() => say(null)}>Angre</button>}
    </section>
  )
}
