import { createFileRoute, Link, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import { pictureUrl, type Picture } from '../api'
import { hold } from '../held'
import { chevronLeft, chevronRight } from '../icon'
import { Slider } from '../slider'
import { isTen, TEN, timeOf, timeWithSecondsOf } from '../times'
import { useTen } from '../useTen'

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
  component: TenMinutes,
})

function TenMinutes() {
  const { tapped } = useLocation().state
  const { history } = useRouter()
  const navigate = Route.useNavigate()
  const { ten, picture, now, list, silent, step, show } = useTen(Route.useParams().ten, tapped, (ten) => {
    navigate({ to: '/natta/$ten', params: { ten }, replace: true, state: true, resetScroll: false }) // Natta is still one step back
  })
  const title = useRef<HTMLHeadingElement>(null)
  const left = useRef(false)

  useLayoutEffect(() => title.current?.focus({ preventScroll: true }), [])

  const pictures = list?.pictures ?? []
  const at = pictures.findIndex(({ id }) => id === picture?.id)
  const start = Date.parse(ten)
  /** Until the list is here the taps are kept, so the button looks ready. */
  const button = (by: number, inside: string, beyond?: Picture | null) => {
    const within = !list || pictures[at + by]
    return {
      props: { 'aria-disabled': silent || !(within || beyond), onClick: () => step(by) },
      text: within || !beyond ? inside : `Til ${timeOf(beyond.receivedAt)}`,
    }
  }
  const previous = button(-1, 'Forrige', list?.before)
  const next = button(1, 'Neste', list?.after)

  return (
    <main className="ten-page">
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
        <Slider label="Bilde" at={at} count={pictures.length} says={picture ? `${timeWithSecondsOf(picture.receivedAt)}, bilde ${at + 1} av ${pictures.length}` : ''} onMove={(to) => show(pictures[to])} />
        <div className="steps">
          <button className="lv-btn" type="button" {...previous.props}>{chevronLeft}{previous.text}</button>
          <button className="lv-btn" type="button" {...next.props}>{next.text}{chevronRight}</button>
        </div>
      </div>
    </main>
  )
}
