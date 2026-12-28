import { createFileRoute, notFound, useHydrated, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Picture } from '../api'
import { Frame, toTitle } from '../Frame'
import { tap, useStrip } from '../marks'
import { MarkStrip } from '../MarkStrip'
import { Marks, NoPicture, PictureRoom } from '../parts'
import { Retry } from '../Retry'
import { dateOf, isTen, MINUTE, TEN, timeOf, timeWithSecondsOf } from '../times'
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
  head: ({ params }) => ({ meta: [{ title: `${isTen(params.ten) ? `Bilder fra ${timeOf(Date.parse(params.ten))}` : 'Siden finnes ikke'}, Lammevakt` }] }),
  component: TenMinutes,
})

function TenMinutes() {
  const { tapped, __TSR_index: place } = useLocation().state
  const { history } = useRouter()
  const navigate = Route.useNavigate()
  const { ten, picture, now, pictures, at, near, silent, askAgain, show, back, on } = useTen(Route.useParams().ten, place, tapped, (ten) => {
    navigate({ to: '/natta/$ten', params: { ten }, replace: true, state: true, resetScroll: false }) // Natta is still one step back
  })
  const left = useRef(false)
  const dragged = useRef(false) // the last move was the slider's
  const [sliding, setSliding] = useState(false) // the slider has the focus and says the time and the place itself, so nothing else says them again

  const { drawn, old, failed, retry } = usePicture(picture, near, dragged.current)

  useLayoutEffect(toTitle, [])

  const start = Date.parse(ten)
  const last = Math.min(start + TEN, now && now > start ? now : Infinity) // the ten minutes can still be under way
  const time = picture && timeWithSecondsOf(picture.receivedAt)
  const isReady = useHydrated() && !!picture // before that a tap is lost
  const strip = useStrip()
  const button = ({ off, press }: typeof on) => ({ 'aria-disabled': off, onClick: () => { setSliding(false); dragged.current = false; press() } }) // a tap can leave the focus on the slider
  const name = ({ beyond }: typeof on, inside: string) => (beyond ? `Til ${timeOf(beyond.receivedAt)}` : inside)

  return (
    <Frame
      back={{ to: '/natta', label: 'Natta', onClick(event) {
        if (!tapped || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault() // Natta is the place before this one, so go there as the phone's own back does
        if (!left.current) history.back()
        left.current = true
      } }}
      behind={drawn?.image}
      tab="/natta"
      hasStrip
      foot={<>
        {strip && <MarkStrip />}
        <Marks picture={time ?? ''} off={!isReady} onMark={(kind) => tap(kind, { at: picture!.receivedAt, ofPicture: true })} />
      </>}
    >
      {failed ? (
        <NoPicture>
          <p id="which" role="alert">Får ikke hentet {time}</p>
          <Retry key={picture!.id} ask={retry} onGone={toTitle} about="which" />
        </NoPicture>
      ) : drawn ? (
        <div className="lv-shot">
          <Drawn image={drawn.image} alt={`Bilde fra fjøset, ${timeWithSecondsOf(drawn.picture.receivedAt)}`} old={old} />
          {old && <span className="lv-tag">Henter {time}</span>}
        </div>
      ) : silent && !picture ? <NoPicture /> : <PictureRoom>{time && `Henter ${time}`}</PictureRoom>}
      <div className="lv-body lv-ten">
        <h1 className="lv-big" tabIndex={-1} aria-live={sliding ? 'off' : 'polite'}>{time ?? '\u00a0'}</h1>
        <p className="lv-pair">
          <span id="list" role="status" aria-live={sliding ? 'off' : 'polite'}>{silent ? 'Får ikke hentet bildene' : at < 0 ? '\u00a0' : `Bilde ${at + 1} av ${pictures.length}`}</span>
          <span className="lv-muted">{(now || silent) && `${dateOf(start)}, ${timeOf(start)}–${timeOf(last === start + TEN ? last - MINUTE : last)}`}</span>
        </p>
        {silent ? <Retry ask={askAgain} onGone={toTitle} about="list" /> : picture && pictures.length > 1 ? (
          <input className="lv-slider" type="range" aria-label="Bilde" aria-valuetext={`${timeWithSecondsOf(picture.receivedAt)}, bilde ${at + 1} av ${pictures.length}`} min={0} max={pictures.length - 1} value={at}
            style={{ '--at': at / (pictures.length - 1) } as React.CSSProperties} onFocus={() => setSliding(true)} onBlur={() => setSliding(false)} onChange={(event) => { dragged.current = true; show(pictures[event.target.valueAsNumber]) }} />
        ) : <div className="lv-slider" />}
        <div className="lv-two lv-even lv-steps">
          <button className="lv-btn" type="button" {...button(back)}>{name(back, 'Forrige')}</button>
          <button className="lv-btn" type="button" {...button(on)}>{name(on, 'Neste')}</button>
        </div>
      </div>
    </Frame>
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
  return <div className={old ? 'lv-drawn lv-old' : 'lv-drawn'} ref={box} />
}
