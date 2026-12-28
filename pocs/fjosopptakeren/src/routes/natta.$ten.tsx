import { createFileRoute, Link, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Picture } from '../api'
import { barnIcon, chevronLeft, chevronRight } from '../icon'
import { MarkButtons } from '../MarkButtons'
import { Retry } from '../Retry'
import { isTen, TEN, timeOf, timeWithSecondsOf } from '../times'
import { usePicture } from '../usePicture'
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
  const { tapped, __TSR_index: place } = useLocation().state
  const { history } = useRouter()
  const navigate = Route.useNavigate()
  const { ten, picture, now, pictures, at, near, silent, askAgain, show, back, on } = useTen(Route.useParams().ten, place, tapped, (ten) => {
    navigate({ to: '/natta/$ten', params: { ten }, replace: true, state: true, resetScroll: false }) // Natta is still one step back
  })
  const title = useRef<HTMLHeadingElement>(null)
  const left = useRef(false)
  const dragged = useRef(false) // the last move was the slider's
  const [sliding, setSliding] = useState(false) // the slider has the focus and says the time and the place itself, so nothing else says them again

  const { drawn, old, failed, retry } = usePicture(picture, near, dragged.current)
  const toTitle = () => title.current?.focus({ preventScroll: true })

  useLayoutEffect(toTitle, [])

  const start = Date.parse(ten)
  const button = ({ off, press }: typeof on) => ({ 'aria-disabled': off, onClick: () => { setSliding(false); dragged.current = false; press() } }) // a tap can leave the focus on the slider
  const name = ({ beyond }: typeof on, inside: string) => (beyond ? `Til ${timeOf(beyond.receivedAt)}` : inside)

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
        <div aria-live="polite">
          {failed && (
            <div className="no-picture not-fetched">
              {barnIcon}
              <p id="which">Får ikke hentet {timeWithSecondsOf(picture!.receivedAt)}</p>
              <Retry key={picture!.id} ask={retry} onGone={toTitle} about="which" />
            </div>
          )}
        </div>
        {silent && !picture && <div className="no-picture">{barnIcon}</div>}
        {!failed && (
          <>
            {drawn && <Drawn image={drawn.image} alt={`Bilde fra fjøset, ${timeWithSecondsOf(drawn.picture.receivedAt)}`} old={old} />}
            {old && <span className="lv-tag">Henter {timeWithSecondsOf(picture!.receivedAt)}</span>}
          </>
        )}
      </div>
      <div className="ten">
        <h1 className="lv-big" ref={title} tabIndex={-1} aria-live={sliding ? 'off' : 'polite'}>{picture ? timeWithSecondsOf(picture.receivedAt) : '\u00a0'}</h1>
        <p className="lv-facts lv-muted">
          <span id="list" role="status" aria-live={sliding ? 'off' : 'polite'}>{silent ? 'Får ikke hentet bildene' : at < 0 ? '\u00a0' : `Bilde ${at + 1} av ${pictures.length}`}</span>
          <span className={silent ? 'gives-way' : undefined}>{(now || silent) && `${timeOf(start)}–${timeOf(now && now > start ? Math.min(start + TEN, now) : start + TEN)}`}</span>
        </p>
        {silent ? <div className="again"><Retry ask={askAgain} onGone={toTitle} about="list" /></div> : picture && pictures.length > 1 ? (
          <input className="lv-slider" type="range" aria-label="Bilde" aria-valuetext={`${timeWithSecondsOf(picture.receivedAt)}, bilde ${at + 1} av ${pictures.length}`} min={0} max={pictures.length - 1} value={at}
            style={{ '--at': at / (pictures.length - 1) } as React.CSSProperties} onFocus={() => setSliding(true)} onBlur={() => setSliding(false)} onChange={(event) => { dragged.current = true; show(pictures[event.target.valueAsNumber]) }} />
        ) : <div className="lv-slider" />}
        <div className="steps">
          <button className="lv-btn" type="button" {...button(back)}>{chevronLeft}{name(back, 'Forrige')}</button>
          <button className="lv-btn" type="button" {...button(on)}>{name(on, 'Neste')}{chevronRight}</button>
        </div>
      </div>
      <MarkButtons picture={picture} onUndone={toTitle} />
    </main>
  )
}

/** The held element itself, not a new `<img>` with its address: that one could download the picture again, and be empty until it came. */
function Drawn({ image, alt, old }: { image: HTMLImageElement; alt: string; old: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    image.className = 'lv-img'
    image.alt = alt
    box.current!.replaceChildren(image)
    return () => image.remove() // else the held element keeps the whole page it stood in
  }, [image, alt])
  return <div className={old ? 'drawn lv-old' : 'drawn'} ref={box} />
}
