import { createFileRoute, Link, Outlet, useLocation, useParams } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { day, pictureUrl, type Picture } from '../api'
import { chevronLeft } from '../icon'
import { dateOf, HOUR, hourOf, tenOf, timeOf } from '../times'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Fjøsopptakeren' }] }),
  component: Night,
})

/** Stays while one of its ten minutes is open, so that going back asks for nothing. */
function Night() {
  const { ten } = useParams({ strict: false })
  const { tapped } = useLocation().state
  const opened = useRef<{ ten: string; scrollY?: number }>(undefined)
  const [seen, setSeen] = useState<Awaited<ReturnType<typeof day>>>()

  useEffect(() => {
    if (!ten && !seen) day().then(setSeen, () => {}) // without an answer the page goes on saying that it fetches (#18 has the rest)
  }, [ten])

  useLayoutEffect(() => {
    if (ten) opened.current = { ten, scrollY: tapped?.scrollY }
    else if (seen && opened.current) {
      if (opened.current.scrollY !== undefined) scrollTo(0, opened.current.scrollY) // after a reload the router tried before the list was here
      document.getElementById(opened.current.ten)?.focus() // the browser scrolls to it when it is off the screen
    }
  }, [ten, seen])

  if (ten) return <Outlet />

  const nothingYet = seen && !seen.before && !seen.pictures.length

  return (
    <main>
      <header className="lv-top">
        <Link className="lv-btn lv-bare" to="/">
          {chevronLeft}
          Fjøset
        </Link>
      </header>
      <div className="night">
        <h1 className="lv-h1">Natta</h1>
        <div role="status">
          {!seen ? (
            <h2 className="lv-h2">Henter natta</h2>
          ) : nothingYet ? (
            <>
              <h2 className="lv-h2">Venter på det første bildet</h2>
              <p className="lv-facts">Kameraet har ikke sendt noe ennå.</p>
            </>
          ) : (
            <p className="sub">Siste døgn til {timeOf(seen.now)}</p>
          )}
        </div>
        {seen && !nothingYet && (
          <>
            {groupBy(seen.pictures, dateOf).map((ofDate) => (
              <section className="day" key={ofDate[0].id}>
                <h2 className="lv-h2">{dateOf(ofDate[0].receivedAt)}</h2>
                {groupBy(ofDate, (at) => Math.floor(at / HOUR)).map((ofHour) => <Hour key={ofHour[0].id} pictures={ofHour} now={seen.now} />)}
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

const Hour = ({ pictures, now }: { pictures: Picture[]; now: number }) => (
  <section className="hour">
    <h3 className="lv-h3">{hourOf(pictures[0].receivedAt)}</h3>
    <ol className="lv-grid">
      {pictures.map((picture) => {
        const [ten, time] = [tenOf(picture.receivedAt), timeOf(picture.receivedAt)]
        return (
          <li key={ten}>
            <Link className="lv-cell" id={ten} to="/natta/$ten" params={{ ten }} state={() => ({ tapped: { picture, now, scrollY } })} aria-label={`Bilder fra ${time}`}>
              <img className="lv-thumb lv-whole" loading="lazy" src={pictureUrl(picture.id)} alt={`Bilde fra fjøset, ${time}`} />
              {time}
            </Link>
          </li>
        )
      })}
    </ol>
  </section>
)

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
