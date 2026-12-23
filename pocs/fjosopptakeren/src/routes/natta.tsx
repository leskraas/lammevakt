import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { day, pictureUrl, type Gap, type Picture } from '../api'
import { DayLine } from '../dayLine'
import { icon } from '../icon'
import { dateOf, duration, HOUR, hourOf, timeOf } from '../times'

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
  const count = seen && `${seen.gaps.length || 'Ingen'} hull over 10 min`

  return (
    <main>
      <header className="lv-top">
        <Link className="lv-btn lv-bare" to="/">
          {icon(20, 2, <path d="M15 5l-7 7 7 7" />)}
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
            <p className="lv-cap"><span>Siste døgn til {timeOf(seen.now)}</span> <span className="count">{count}</span></p>
          )}
        </div>
        {seen && !nothingYet && (
          <>
            <DayLine now={seen.now} gaps={seen.gaps} first={seen.before ? undefined : seen.pictures.at(-1)!.receivedAt} label={`Siste døgn: ${count!.toLowerCase()}`} />
            {groupBy(inOrder(seen), dateOf).map((ofDate) => (
              <section className="day" key={ofDate[0].at}>
                <h2 className="lv-h2">{dateOf(ofDate[0].at)}</h2>
                {groupBy(ofDate, (at) => Math.floor(at / HOUR)).map((ofHour) => <Hour key={ofHour[0].at} rows={ofHour} now={seen.now} />)}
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

type Row = { at: number; picture: Picture } | { at: number; gap: Gap }

/** Newest first, with each gap between the pictures it lies between: under the first one after it, or on top while it goes on. */
function inOrder({ now, pictures, gaps }: { now: number; pictures: Picture[]; gaps: Gap[] }): Row[] {
  const rows = [...pictures.map((picture) => ({ at: picture.receivedAt, picture })), ...gaps.map((gap) => ({ at: gap.to ?? now, gap }))]
  return rows.sort((a, b) => b.at - a.at) // a gap has the time of the picture it stands under, and the sort keeps their order
}

function Hour({ rows, now }: { rows: Row[]; now: number }) {
  const gaps = rows.filter((row) => 'gap' in row).length
  return (
    <section className="hour">
      <div className="lv-cap">
        <h3 className="lv-h3">{hourOf(rows[0].at)}</h3>
        {gaps > 0 && <span> {gaps} hull</span>}
      </div>
      <ol className="lv-grid">
        {rows.map((row) => ('gap' in row ? <GapRow key={row.gap.from} gap={row.gap} now={now} /> : <Cell key={row.picture.id} picture={row.picture} />))}
      </ol>
    </section>
  )
}

const Cell = ({ picture: { id, receivedAt } }: { picture: Picture }) => (
  <li className="lv-cell">
    <img className="lv-thumb lv-whole" loading="lazy" src={pictureUrl(id)} alt={`Bilde fra fjøset, ${timeOf(receivedAt)}`} />
    {timeOf(receivedAt)}
  </li>
)

function GapRow({ gap: { from, to }, now }: { gap: Gap; now: number }) {
  const began = from < now - 24 * HOUR ? `${dateOf(from)} ${timeOf(from)}` : timeOf(from)
  return (
    <li className={to ? 'lv-gap' : 'lv-gap lv-gapnow'}>
      <span><b>{duration((to ?? now) - from).flat().join('\u00a0')}</b> uten bilder</span>{' '}
      <span className="lv-muted">{began}–{to ? timeOf(to) : 'nå'}</span>
    </li>
  )
}

function dayStart(now: number) {
  const start = now - 24 * HOUR
  return `${dateOf(start)} ${timeOf(start)}`
}

/** In the order each group first turns up. */
function groupBy(rows: Row[], groupOf: (at: number) => string | number) {
  const groups = new Map<string | number, Row[]>()
  for (const row of rows) {
    const group = groupOf(row.at)
    groups.set(group, [...(groups.get(group) ?? []), row])
  }
  return [...groups.values()]
}
