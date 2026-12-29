import { createFileRoute, Link, Outlet, useHydrated, useLocation, useParams, useRouter } from '@tanstack/react-router'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { allMarks, pictureUrl, type Gap, type Mark, type Picture } from '../api'
import { Frame, scrollerOf } from '../Frame'
import { hold, letGo } from '../held'
import { chevronRight } from '../icon'
import { useMarkSlip } from '../MarkButtons'
import { marksAnswered, useMarks } from '../marks'
import { NoPicture } from '../parts'
import { Retry } from '../Retry'
import { Strip, StripWaits } from '../Strip'
import { beganAt, dateAndTimeOf, dateOf, duration, groupBy, HOUR, PATIENCE, TEN, tenOf, timeOf } from '../times'
import { useNight } from '../useNight'
import { toTitle } from '../usePassOn'
import { Way } from '../way'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Lammevakt' }] }),
  component: Night,
})

/** How many hours of pictures stand on the page at first, and how many more each tap brings. */
const HOURS = 4

/** Stays while one of its ten minutes is open, so that going back asks for nothing, and no picture is downloaded twice. */
function Night() {
  const { ten } = useParams({ strict: false })
  const { tapped } = useLocation().state
  const router = useRouter()
  const opened = useRef<{ ten: string; top?: number }>(undefined)
  const { seen, silent, ask } = useNight(!ten)
  const [hours, setHours] = useState(HOURS)
  const marks = useAllMarks(seen)
  const slip = useMarkSlip()

  useEffect(() => letGo, [])

  useLayoutEffect(() => {
    if (ten) opened.current = tapped ? { ten: tenOf(tapped.picture.receivedAt), top: tapped.top } : { ten } // the ones that were tapped, also when the farmer has gone on into others
    else if (seen && opened.current) {
      const { ten, top } = opened.current
      const back = Math.ceil((seen.now - Date.parse(ten)) / HOUR)
      if (back > hours && back <= 24) return setHours(Math.min(24, Math.ceil(back / HOURS) * HOURS)) // it was opened by its address, or the day is newer
      opened.current = undefined // once: a newer day must not move the farmer back
      const picture = document.getElementById(ten) // it can have left the day
      if (!picture) return toTitle()
      const place = () => {
        if (top !== undefined) scrollerOf(picture).scrollBy(0, picture.getBoundingClientRect().top - top) // where it stood when it was tapped, also in a newer day
        else picture.scrollIntoView({ block: 'center' })
      }
      picture.focus({ preventScroll: true })
      place()
      return router.subscribe('onRendered', place) // after the router, which scrolls to the old number: another place in a newer day
    }
  }, [ten, seen, hours])

  if (ten) return <Outlet />

  const first = seen && (seen.before ? undefined : seen.pictures.at(-1)?.receivedAt)
  const rows = seen && inOrder(seen)
  const from = seen && hours < 24 ? seen.now - hours * HOUR : -Infinity
  const shown = rows?.filter((row) => row.at >= from)
  const next = rows?.[shown!.length]
  const isEmpty = seen && !seen.before && !seen.pictures.length
  return (
    <Frame title="Natta" right={seen && <span className="lv-muted">{dateOf(seen.now)}</span>} tab="/natta" foot={slip}>
      {isEmpty && <NoPicture>Ingen bilder ennå</NoPicture>}
      <div className="lv-body lv-night">
        <div className={seen && 'heard'} role="status">
          {seen ? isEmpty ? 'Natta er hentet. Ingen bilder ennå' : `Natta er hentet, til ${timeOf(seen.now)}` : silent ? <h2 className="lv-say">Får ikke kontakt med Lammevakt.</h2> : <StripWaits>Henter natta</StripWaits>}
        </div>
        {!seen ? silent ? <Retry ask={ask} onGone={toTitle} /> : <NightWaits /> : !isEmpty && (
          <>
            <Strip now={seen.now} gaps={seen.gaps} first={first} marks={marks} />
            {groupBy(shown!, dateOf).map((ofDate, i) => (
              <Fragment key={dateOf(ofDate[0].at)}>
                {i > 0 && <h2 className="lv-h3">{dateOf(ofDate[0].at)}</h2>}
                {groupBy(ofDate, hourNumber).map((ofHour) => (
                  <ol className="lv-grid" key={hourNumber(ofHour[0].at)}>
                    {ofHour.map((row) => ('gap' in row ? <GapRow key={row.gap.from} gap={row.gap} now={seen.now} /> : <SmallPicture key={row.picture.id} picture={row.picture} dayTo={seen.now} />))}
                  </ol>
                ))}
              </Fragment>
            ))}
            {next // in a long gap the next four hours can have nothing in them
              ? <button className="lv-btn" type="button" onClick={() => setHours(Math.ceil((seen.now - next.at) / HOUR / HOURS) * HOURS)}>Vis fire timer til</button>
              : <p className="lv-muted lv-small">{first ? `Første bilde kom ${timeOf(first)}` : `Døgnet starter ${dateAndTimeOf(seen.now - 24 * HOUR)}`}</p>}
          </>
        )}
        <ul className="lv-glass lv-rows">
          <li><Way className="lv-row" to="/merkinger"><span><b>Merkinger</b><small>Lam født og måtte hjelpe</small></span>{chevronRight}</Way></li>
          <li><Way className="lv-row" to="/tall"><span><b>Tall for 7 dager</b><small>Hull og bilder</small></span>{chevronRight}</Way></li>
        </ul>
      </div>
    </Frame>
  )
}

/** The moments of all marks: those the database had when the day came, as on «Merkinger», and what has been stored or taken back here since. Without an answer only these, and the strip says nothing of marks in words. */
function useAllMarks(day: unknown) {
  const [read, setRead] = useState<Mark[]>([])
  const { stored, takenBack } = useMarks()
  useEffect(() => {
    if (!day) return
    const question = new AbortController(), { signal } = question
    const limit = setTimeout(() => question.abort(), 2 * PATIENCE) // the database may have to wake
    marksAnswered(signal).then(() => allMarks({ signal })).then((all) => signal.aborted || setRead(all), () => {})
    return () => {
      clearTimeout(limit)
      question.abort()
    }
  }, [day])
  return useMemo(() => [...read.filter((one) => !takenBack.some(({ kind, at }) => kind === one.kind && at === one.at)).map(({ at }) => at), ...stored], [read, stored, takenBack])
}

/** The places of the pictures, with the times the phone's own clock says they will have. */
function NightWaits() {
  const isHydrated = useHydrated()
  const now = Math.floor(Date.now() / TEN) * TEN
  const times = Array.from({ length: 6 * HOURS }, (_, i) => ({ at: now - i * TEN }))
  return groupBy(times, hourNumber).map((ofHour) => (
    <ol className="lv-grid" key={ofHour[0].at} aria-hidden="true">
      {ofHour.map(({ at }) => <li key={at} className="lv-cell"><span className="lv-thumb lv-whole" />{isHydrated ? timeOf(at) : '\u00a0'}</li>)}
    </ol>
  ))
}

type Row = { at: number; picture: Picture } | { at: number; gap: Gap }

/** Newest first, with each gap between the pictures it lies between: under the first one after it, or on top while it goes on. */
function inOrder({ now, pictures, gaps }: { now: number; pictures: Picture[]; gaps: Gap[] }): Row[] {
  const rows = [...pictures.map((picture) => ({ at: picture.receivedAt, picture })), ...gaps.map((gap) => ({ at: gap.to ?? now, gap }))]
  return rows.sort((a, b) => b.at - a.at) // a gap has the time of the picture it stands under, and the sort keeps their order
}

/** Fetched when it is less than 300 px from the screen. `loading="lazy"` fetches more than half of the day at once. */
function SmallPicture({ picture, dayTo }: { picture: Picture; dayTo: number }) {
  const { id, receivedAt } = picture
  const [ten, time] = [tenOf(receivedAt), timeOf(receivedAt)]
  const cell = useRef<HTMLLIElement>(null)
  const [near, setNear] = useState(false)
  const [failedIn, setFailedIn] = useState<number>() // the day it failed in: the next one tries it again, and so does the way back from ten minutes
  const failed = failedIn === dayTo

  useEffect(() => {
    if (near || failed) return
    const observer = new IntersectionObserver((changes) => {
      if (!changes.some((change) => change.isIntersecting)) return
      setNear(true)
    }, { root: scrollerOf(cell.current!), rootMargin: '300px 0px' })
    observer.observe(cell.current!)
    return () => observer.disconnect()
  }, [near, failed])

  function fail() {
    setFailedIn(dayTo)
    setNear(false) // the next day tries it only when it is near the screen then
  }

  return (
    <li ref={cell}>
      <Link className="lv-cell" id={ten} to="/natta/$ten" params={{ ten }} state={() => ({ tapped: { picture, now: dayTo, top: cell.current?.getBoundingClientRect().top } })} aria-label={`Bilder fra ${time}`}>
        {near && !failed ? (
          <img className="lv-thumb lv-whole" src={pictureUrl(id)} alt={`Bilde fra fjøset, ${time}`} ref={hold} onError={fail} />
        ) : (
          <span className={failed ? 'lv-thumb lv-whole lv-missing' : 'lv-thumb lv-whole'} />
        )}
        {time}
      </Link>
    </li>
  )
}

/** A gap keeps its place among the pictures. One going on now stands on top. */
function GapRow({ gap: { from, to }, now }: { gap: Gap; now: number }) {
  return (
    <li className={to ? 'lv-gap' : 'lv-gap lv-gapnow'}>
      {duration((to ?? now) - from).flat().join('\u00a0')} uten bilder, {beganAt(from, now)}–{to ? timeOf(to) : 'nå'}
    </li>
  )
}

const hourNumber = (at: number) => Math.floor(at / HOUR)
