import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { day, pictureUrl, type Picture } from '../api'
import { clockTime, dateOf, HOUR, hourOf, timeOf } from '../times'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Fjøsopptakeren' }] }),
  component: Night,
})

function Night() {
  const [seen, setSeen] = useState<Awaited<ReturnType<typeof day>>>()

  useEffect(() => {
    day().then(setSeen, () => {}) // without an answer the page goes on saying that it fetches (#18 has the rest)
  }, [])

  const nothingYet = seen && !seen.before && !seen.pictures.length

  return (
    <main>
      <header className="lv-top">
        <Link className="lv-btn lv-bare" to="/">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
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
                {groupBy(ofDate, (at) => Math.floor(at / HOUR)).map((ofHour) => <Hour key={ofHour[0].id} pictures={ofHour} />)}
              </section>
            ))}
            <p className="end">
              {seen.before ? `Døgnet starter ${clockTime(seen.now - 24 * HOUR, 24 * HOUR)}` : `Første bilde kom ${timeOf(seen.pictures.at(-1)!.receivedAt)}`}
            </p>
          </>
        )}
      </div>
    </main>
  )
}

const Hour = ({ pictures }: { pictures: Picture[] }) => (
  <section className="hour">
    <h3 className="lv-h3">{hourOf(pictures[0].receivedAt)}</h3>
    <ol className="lv-grid">
      {pictures.map(({ id, receivedAt }) => (
        <li className="lv-cell" key={id}>
          <img className="lv-thumb lv-whole" loading="lazy" src={pictureUrl(id)} alt={`Bilde fra fjøset, ${timeOf(receivedAt)}`} />
          {timeOf(receivedAt)}
        </li>
      ))}
    </ol>
  </section>
)

/** In the order each group first turns up. Not by neighbours: the times can disagree with the order by a moment, and a group must not come twice. */
function groupBy(pictures: Picture[], groupOf: (at: number) => string | number) {
  const groups = new Map<string | number, Picture[]>()
  for (const picture of pictures) {
    const group = groupOf(picture.receivedAt)
    groups.set(group, [...(groups.get(group) ?? []), picture])
  }
  return [...groups.values()]
}
