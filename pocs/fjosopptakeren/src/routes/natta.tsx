import { createFileRoute, Link, Outlet, useHydrated, useLocation, useParams, useRouter } from '@tanstack/react-router'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pictureUrl, type Gap, type Picture } from '../api'
import { Frame, toTitle } from '../Frame'
import { hold, letGo } from '../held'
import { chevronRight } from '../icon'
import { useKnownMarks } from '../marks'
import { Retry } from '../Retry'
import { Strip } from '../Strip'
import { dateAndTimeOf, dateOf, duration, groupBy, HOUR, hourOf, TEN, tenOf, timeOf } from '../times'
import { useNight } from '../useNight'
import { Way } from '../way'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Lammevakt' }] }),
  component: Night,
})

/** How many hours of pictures are shown at first, and how many more each time. */
const HOURS = 4

/** What scrolls: the page's middle, or with text at 200 % the whole page (styles.css). */
const scrollerOf = (inside: Element) => inside.closest(matchMedia('(max-width: 280px)').matches ? '.lv-page' : '.lv-main-part')!

/** Stays while one of its ten minutes is open, so that going back asks for nothing, and no picture is downloaded twice. */
function Night() {
  const { ten } = useParams({ strict: false })
  const { tapped } = useLocation().state
  const router = useRouter()
  const opened = useRef<{ ten: string; top?: number }>(undefined)
  const { seen, silent, ask } = useNight(!ten)
  const marks = useKnownMarks()
  const isHydrated = useHydrated()
  const [shown, setShown] = useState(HOURS)
  const all = useMemo(() => seen && groupBy(inOrder(seen), hourNumber), [seen]) // the hours with something in them, newest first
  const left = all ? all.length - shown : 0

  useEffect(() => letGo, [])

  useLayoutEffect(() => {
    if (ten) opened.current = tapped ? { ten: tenOf(tapped.picture.receivedAt), top: tapped.top } : { ten } // the ones that were tapped, also when the farmer has gone on into others
    else if (all && opened.current) {
      const { ten, top } = opened.current
      const at = all.findIndex((rows) => rows.some((row) => 'picture' in row && tenOf(row.at) === ten))
      if (at >= shown) return setShown(Math.ceil((at + 1) / HOURS) * HOURS) // and then once more
      opened.current = undefined // once: a newer day must not move the farmer back
      const picture = document.getElementById(ten)
      if (!picture) return toTitle() // it has left the day
      const place = () => {
        if (top !== undefined) scrollerOf(picture).scrollBy(0, picture.getBoundingClientRect().top - top) // where it stood when it was tapped, also in a newer day
        else picture.scrollIntoView({ block: 'center' })
      }
      picture.focus({ preventScroll: true })
      place()
      return router.subscribe('onRendered', place) // after the router, which scrolls to the old number: another place in a newer day
    }
  }, [ten, all, shown])

  if (ten) return <Outlet />

  const isEmpty = seen && !seen.before && !seen.pictures.length
  const now = seen?.now ?? (isHydrated ? Date.now() : undefined)
  const first = seen && !seen.before ? seen.pictures.at(-1)?.receivedAt : undefined

  return (
    <Frame title="Natta" tab="/natta" right={now && <span className="lv-muted">{dateOf(now)}</span>}>
      <div className="lv-body">
        <div className={seen && !isEmpty ? 'heard' : 'lv-glass lv-says'} role="status">
          <p className={seen || silent ? undefined : 'lv-muted'}>{isEmpty ? 'Ingen bilder ennå. Kameraet er ikke koblet til.' : seen ? `Natta er hentet, til ${timeOf(seen.now)}` : silent ? 'Får ikke kontakt med Lammevakt' : 'Henter natta'}</p>
        </div>
        {seen && !isEmpty && <Strip now={seen.now} gaps={seen.gaps.map(({ from, to }) => ({ from, to: to ?? undefined }))} first={first} marks={marks} />}
        {!seen && silent && <Retry ask={ask} onGone={toTitle} />}
        {isEmpty && <Way className="lv-btn lv-main" to="/kamera">Koble til kameraet</Way>}
        {!seen && !silent && isHydrated && <Rooms now={Date.now()} />}
        {seen && all!.slice(0, shown).map((rows, i) => (
          <Fragment key={hourNumber(rows[0].at)}>
            {i > 0 && dateOf(rows[0].at) !== dateOf(all![i - 1][0].at) && <h2 className="lv-h3">{dateOf(rows[0].at)}</h2>}
            <ol className="lv-grid" aria-label={`Klokka ${hourOf(rows[0].at)}`}>
              {rows.map((row) => ('gap' in row ? <GapRow key={row.gap.from} gap={row.gap} now={seen.now} /> : <SmallPicture key={row.picture.id} picture={row.picture} dayTo={seen.now} />))}
            </ol>
          </Fragment>
        ))}
        {left > 0 && <button className="lv-btn" type="button" onClick={() => setShown(shown + HOURS)}>Vis {['', 'en time', 'to timer', 'tre timer'][left] ?? 'fire timer'} til</button>}
        {seen && !isEmpty && left <= 0 && <p className="lv-muted lv-small">{first ? `Første bilde kom ${timeOf(first)}` : `Døgnet starter ${dateAndTimeOf(seen.now - 24 * HOUR)}`}</p>}
        <ul className="lv-glass lv-rows">
          <li><Way className="lv-row" to="/merkinger"><span><b>Merkinger</b><small>Lam født og måtte hjelpe</small></span>{chevronRight}</Way></li>
          <li><Way className="lv-row" to="/tall"><span><b>Tall for 7 dager</b><small>Hull og bilder</small></span>{chevronRight}</Way></li>
        </ul>
      </div>
    </Frame>
  )
}

type Row = { at: number; picture: Picture } | { at: number; gap: Gap }

/** Newest first, with each gap between the pictures it lies between: under the first one after it, or on top while it goes on. */
function inOrder({ now, pictures, gaps }: { now: number; pictures: Picture[]; gaps: Gap[] }): Row[] {
  const rows = [...pictures.map((picture) => ({ at: picture.receivedAt, picture })), ...gaps.map((gap) => ({ at: gap.to ?? now, gap }))]
  return rows.sort((a, b) => b.at - a.at) // a gap has the time of the picture it stands under, and the sort keeps their order
}

/** The places of the pictures on their way, as many as there will be when none are missing, so nothing jumps when they come. */
function Rooms({ now }: { now: number }) {
  const last = Math.floor(now / TEN) * TEN
  const tens = Array.from({ length: Math.floor((last % HOUR) / TEN) + 1 + (HOURS - 1) * 6 }, (_, i) => ({ at: last - i * TEN }))
  return groupBy(tens, hourNumber).map((ofHour) => (
    <div className="lv-grid" aria-hidden="true" key={ofHour[0].at}>
      {ofHour.map(({ at }) => <div className="lv-cell" key={at}><span className="lv-thumb lv-room" />{timeOf(at)}</div>)}
    </div>
  ))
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
          <img className="lv-thumb" src={pictureUrl(id)} alt={`Bilde fra fjøset, ${time}`} ref={hold} onError={fail} />
        ) : (
          <span className={failed ? 'lv-thumb lv-missing' : 'lv-thumb lv-room'} />
        )}
        {time}
      </Link>
    </li>
  )
}

function GapRow({ gap: { from, to }, now }: { gap: Gap; now: number }) {
  const began = from < now - 24 * HOUR ? dateAndTimeOf(from) : timeOf(from)
  return (
    <li className={to ? 'lv-gap' : 'lv-gap lv-gapnow'}>
      {duration((to ?? now) - from).flat().join('\u00a0')} uten bilder, {began}–{to ? timeOf(to) : 'nå'}
    </li>
  )
}

const hourNumber = (at: number) => Math.floor(at / HOUR)
