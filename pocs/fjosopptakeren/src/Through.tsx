import { useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import type { Picture } from './api'
import { Frame } from './Frame'
import { NoPicture } from './parts'
import { Retry } from './Retry'
import { keepShape } from './shape'
import { softCopy } from './softCopy'
import { timeOf, timeWithSecondsOf } from './times'
import { toTitle } from './usePassOn'
import { usePicture } from './usePicture'

/** One way on from the picture shown. `off`: there is none. `beyond`: the picture it leads to, when that is not among these. */
type Step = { off?: boolean; beyond?: Picture | null; press: () => void }
type Props = Pick<ComponentProps<typeof Frame>, 'back' | 'right' | 'tab' | 'foot'> & {
  /** The picture shown, those it is one of, and its place among them. */
  picture?: Picture
  pictures: Picture[]
  at: number
  /** Those to fetch ahead. */
  near: Picture[]
  /** What the pictures are from: «7. april, 02:20–02:29». */
  range: string
  /** The list did not come. */
  silent?: boolean
  askAgain: () => Promise<void>
  show: (picture: Picture) => void
  previous: Step
  next: Step
  /** The place of what was marked, as a stroke above the slider. */
  marked?: number
  children?: ReactNode
}

/** Picture by picture: the picture whole, its time, a slider through the others, and the one before and after. */
export function Through({ picture, pictures, at, near, range, silent, askAgain, show, previous, next, marked, ...frame }: Props) {
  const dragged = useRef(false) // the last move was the slider's
  const [sliding, setSliding] = useState(false) // the slider has the focus and says the time and the place itself, so nothing else says them again
  const { drawn, old, failed, retry } = usePicture(picture, near, dragged.current)
  const copy = useMemo(() => drawn && softCopy(drawn.image), [drawn?.image])

  useLayoutEffect(toTitle, [])

  const button = ({ off, press }: Step) => ({ 'aria-disabled': off, onClick: () => { setSliding(false); dragged.current = false; press() } }) // a tap can leave the focus on the slider
  const name = ({ beyond }: Step, inside: string) => (beyond ? `Til ${timeOf(beyond.receivedAt)}` : inside)
  const last = pictures.length - 1
  return (
    <Frame {...frame} behind={copy} dim={old}>
      {failed || (silent && !picture) ? (
        <NoPicture>{failed && <><p id="which" role="alert">Får ikke hentet {timeWithSecondsOf(picture!.receivedAt)}</p><Retry key={picture!.id} ask={retry} onGone={toTitle} about="which" /></>}</NoPicture>
      ) : (
        <div className={drawn ? 'lv-shot' : 'lv-shot lv-waits'} style={drawn && { '--ratio': drawn.image.naturalWidth / drawn.image.naturalHeight } as CSSProperties}>
          {drawn && <Drawn image={drawn.image} alt={`Bilde fra fjøset, ${timeWithSecondsOf(drawn.picture.receivedAt)}`} old={old} />}
          {(old || !drawn) && <span className="lv-tag" role="status">Henter {picture ? timeWithSecondsOf(picture.receivedAt) : 'bildene'}</span>}
        </div>
      )}
      <div className="lv-body">
        <h1 className="lv-big lv-clock" tabIndex={-1} aria-live={sliding ? 'off' : 'polite'}>{picture ? timeWithSecondsOf(picture.receivedAt) : '\u00a0'}</h1>
        <p className="lv-pair">
          <span id="list" role="status" aria-live={sliding ? 'off' : 'polite'}>{silent ? 'Får ikke hentet bildene' : at < 0 ? '\u00a0' : `Bilde ${at + 1} av ${pictures.length}`}</span>
          <span className="lv-muted">{range}</span>
        </p>
        {silent ? <Retry ask={askAgain} onGone={toTitle} about="list" /> : picture && last > 0 ? (
          <div className="lv-slides">
            {marked !== undefined && <i className="lv-stroke" style={{ '--at': marked / last } as CSSProperties} aria-hidden="true" />}
            <input className="lv-slider" type="range" aria-label="Bilde" aria-valuetext={`${timeWithSecondsOf(picture.receivedAt)}, bilde ${at + 1} av ${pictures.length}`} min={0} max={last} value={at}
              style={{ '--at': at / last } as CSSProperties} onFocus={() => setSliding(true)} onBlur={() => setSliding(false)} onChange={(event) => { dragged.current = true; show(pictures[event.target.valueAsNumber]) }} />
          </div>
        ) : <div className="lv-slider" />}
        <div className="lv-two lv-equal">
          <button className="lv-btn" type="button" {...button(previous)}>{name(previous, 'Forrige')}</button>
          <button className="lv-btn" type="button" {...button(next)}>{name(next, 'Neste')}</button>
        </div>
      </div>
    </Frame>
  )
}

/** The held element itself, not a new `<img>` with its address: that one could download the picture again, and be empty until it came. */
export function Drawn({ image, alt, old }: { image: HTMLImageElement; alt: string; old: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    keepShape(image)
    image.className = 'lv-img'
    image.alt = alt
    box.current!.replaceChildren(image)
    return () => image.remove() // else the held element keeps the whole page it stood in
  }, [image, alt])
  return <div className={old ? 'lv-drawn lv-old' : 'lv-drawn'} ref={box} />
}
