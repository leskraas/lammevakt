import { createFileRoute, Link, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import { pictureUrl, type Picture } from '../api'
import { hold } from '../held'
import { chevronLeft, chevronRight } from '../icon'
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
  const button = (by: number, beyond?: Picture | null) => ({ 'aria-disabled': silent || !(!list || pictures[at + by] || beyond), onClick: () => step(by) }) // until the list is here the taps are kept, so it looks ready
  const name = (by: number, inside: string, beyond?: Picture | null) => (pictures[at + by] || !beyond ? inside : `Til ${timeOf(beyond.receivedAt)}`)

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
        {picture && pictures.length > 1 ? (
          <input className="lv-slider" type="range" aria-label="Bilde" aria-valuetext={`${timeWithSecondsOf(picture.receivedAt)}, bilde ${at + 1} av ${pictures.length}`} min={0} max={pictures.length - 1} value={at}
            style={{ '--at': at / (pictures.length - 1) } as React.CSSProperties} onChange={(event) => show(pictures[event.target.valueAsNumber])} />
        ) : <div className="lv-slider" />}
        <div className="steps">
          <button className="lv-btn" type="button" {...button(-1, list?.before)}>{chevronLeft}{name(-1, 'Forrige', list?.before)}</button>
          <button className="lv-btn" type="button" {...button(1, list?.after)}>{name(1, 'Neste', list?.after)}{chevronRight}</button>
        </div>
      </div>
    </main>
  )
}
