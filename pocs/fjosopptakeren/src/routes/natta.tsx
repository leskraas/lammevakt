import { createFileRoute, Link, Outlet, useLocation, useParams, useRouter } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pictureUrl, type Picture } from '../api'
import { hold, letGo } from '../held'
import { chevronLeft } from '../icon'
import { Retry } from '../Retry'
import { dateOf, HOUR, hourOf, tenOf, timeOf } from '../times'
import { useNight } from '../useNight'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Fjøset' }] }),
  component: Night,
})

/** Stays while one of its ten minutes is open, so that going back asks for nothing, and no picture is downloaded twice. */
function Night() {
  const { ten } = useParams({ strict: false })
  const { tapped } = useLocation().state
  const router = useRouter()
  const opened = useRef<{ ten: string; top?: number }>(undefined)
  const { seen, silent, ask } = useNight(!ten)
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => letGo, [])

  useLayoutEffect(() => {
    if (ten) opened.current = { ten, top: tapped?.top }
    else if (seen && opened.current) {
      const { ten, top } = opened.current
      opened.current = undefined // once: a newer day must not move the farmer back
      const picture = document.getElementById(ten)
      const target = picture ?? title.current! // it can have left the day
      const place = () => {
        if (picture && top !== undefined) scrollBy(0, picture.getBoundingClientRect().top - top) // where it stood when it was tapped, also in a newer day
        else target.scrollIntoView({ block: 'center' })
      }
      target.focus({ preventScroll: true })
      place()
      return router.subscribe('onRendered', place) // after the router, which scrolls to the old number: another place in a newer day
    }
  }, [ten, seen])

  if (ten) return <Outlet />

  const nothingYet = seen && !seen.before && !seen.pictures.length

  return (
    <main>
      <header className="lv-top">
        <Link className="lv-btn lv-bare lv-back" to="/">
          {chevronLeft}
          Fjøset
        </Link>
      </header>
      <div className="night">
        <h1 className="lv-h1" ref={title} tabIndex={-1}>Natta</h1>
        <div role="status">
          {!seen ? (
            <h2 className="lv-h2">{silent ? 'Får ikke kontakt med Lammevakt' : 'Henter natta'}</h2>
          ) : nothingYet ? (
            <>
              <h2 className="lv-h2">Venter på det første bildet</h2>
              <p className="lv-facts">Kameraet har ikke sendt noe ennå.</p>
            </>
          ) : (
            <p className="sub">Siste døgn til {timeOf(seen.now)}</p>
          )}
        </div>
        {!seen && silent && <Retry ask={ask} onGone={() => title.current?.focus()} />}
        {seen && !nothingYet && (
          <>
            {groupBy(seen.pictures, dateOf).map((ofDate) => (
              <section className="day" key={dateOf(ofDate[0].receivedAt)}>
                <h2 className="lv-h2">{dateOf(ofDate[0].receivedAt)}</h2>
                {groupBy(ofDate, hourNumber).map((ofHour) => (
                  <Hour key={hourNumber(ofHour[0].receivedAt)} pictures={ofHour} dayTo={seen.now} />
                ))}
              </section>
            ))}
            <p className="end">
              {seen.before ? `Døgnet starter ${dayStart(seen.now)}` : `Første bilde kom ${timeOf(seen.pictures.at(-1)!.receivedAt)}`}
            </p>
          </>
        )}
      </div>
    </main>
  )
}

const Hour = ({ pictures, dayTo }: { pictures: Picture[]; dayTo: number }) => (
  <section className="hour">
    <h3 className="lv-h3">{hourOf(pictures[0].receivedAt)}</h3>
    <ol className="lv-grid">
      {pictures.map((picture) => <SmallPicture key={picture.id} picture={picture} dayTo={dayTo} />)}
    </ol>
  </section>
)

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
    }, { rootMargin: '300px 0px' })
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

const hourNumber = (at: number) => Math.floor(at / HOUR)

function dayStart(now: number) {
  const start = now - 24 * HOUR
  return `${dateOf(start)} ${timeOf(start)}`
}

/** In the order each group first turns up. Not by neighbours: the times can disagree with the order by a moment, and a group must not come twice. */
function groupBy(pictures: Picture[], groupOf: (at: number) => string | number) {
  const groups = new Map<string | number, Picture[]>()
  for (const picture of pictures) {
    const group = groupOf(picture.receivedAt)
    groups.set(group, [...(groups.get(group) ?? []), picture])
  }
  return [...groups.values()]
}
