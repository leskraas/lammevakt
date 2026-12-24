import { createFileRoute, Link, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef, useState } from 'react'
import { pictureUrl, tenMinutes, type Picture } from '../api'
import { hold } from '../held'
import { chevronLeft, chevronRight } from '../icon'
import { isTen, TEN, timeOf, timeWithSecondsOf } from '../times'

/** What Natta knows when a picture is tapped. It stays with the place in the history, also through a reload. */
declare module '@tanstack/react-router' {
  interface HistoryState {
    tapped?: { picture: Picture; now: number; top?: number }
  }
}

export const Route = createFileRoute('/natta/$ten')({
  beforeLoad: ({ params }) => {
    if (!isTen(params.ten)) throw notFound()
  },
  head: ({ params }) => ({ meta: [{ title: `${isTen(params.ten) ? `Bilder fra ${timeOf(Date.parse(params.ten))}` : 'Siden finnes ikke'}, Fjøset` }] }),
  remountDeps: ({ params }) => params,
  component: TenMinutes,
})

function TenMinutes() {
  const { ten } = Route.useParams()
  const { tapped } = useLocation().state
  const { history } = useRouter()
  const [pictures, setPictures] = useState<Picture[]>([])
  const [picture, setPicture] = useState<Picture>()
  const [now, setNow] = useState<number>()
  const title = useRef<HTMLHeadingElement>(null)
  const left = useRef(false)

  // Not while rendering: the server does not know what was tapped.
  useLayoutEffect(() => {
    setPicture(tapped?.picture)
    setNow(tapped?.now)
    title.current?.focus({ preventScroll: true })
    tenMinutes({ data: ten }).then((told) => {
      setPictures(told.pictures)
      setPicture(told.pictures.find(({ id }) => id === tapped?.picture.id) ?? told.pictures[0])
      setNow(told.now)
    }, () => {}) // without an answer the count stays empty (#18 has the rest)
  }, [])

  // By the id, never the time: two pictures can have the same.
  const at = pictures.findIndex(({ id }) => id === picture?.id)
  const step = (by: number) => ({
    'aria-disabled': !pictures[at + by],
    onClick: () => pictures[at + by] && setPicture(pictures[at + by]),
  })
  const start = Date.parse(ten)

  return (
    <main>
      <header className="lv-top">
        <Link className="lv-btn lv-bare lv-back" to="/natta" resetScroll={false} onClick={(event) => {
          if (!tapped || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault() // Natta is the place before this one, so go there as the phone's own back does
          if (!left.current) history.back()
          left.current = true
        }}>
          {chevronLeft}
          Natta
        </Link>
      </header>
      <div className="lv-shot">
        {picture && <img className="lv-img" key={picture.id} decoding="sync" src={pictureUrl(picture.id)} alt={`Bilde fra fjøset, ${timeWithSecondsOf(picture.receivedAt)}`} ref={hold} />}
      </div>
      <div className="ten">
        <h1 className="lv-big" ref={title} tabIndex={-1} aria-live="polite">{picture ? timeWithSecondsOf(picture.receivedAt) : '\u00a0'}</h1>
        <p className="lv-facts lv-muted">
          <span role="status">{at < 0 ? '\u00a0' : `Bilde ${at + 1} av ${pictures.length}`}</span>
          <span>{now && `${timeOf(start)}–${timeOf(now > start ? Math.min(start + TEN, now) : start + TEN)}`}</span>
        </p>
        <div className="steps">
          <button className="lv-btn" type="button" {...step(-1)}>{chevronLeft}Forrige</button>
          <button className="lv-btn" type="button" {...step(1)}>Neste{chevronRight}</button>
        </div>
      </div>
    </main>
  )
}
