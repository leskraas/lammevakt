import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Frame } from '../Frame'
import { NoPicture, PictureWaits } from '../parts'
import { dateOf, HOUR, LIMIT, MINUTE, timeOf } from '../times'

/** One picture in the film. */
export type FilmPicture = { id: string; at: number }
/** How it goes with a picture: what to show, that it can't be fetched, or nothing while it is on its way. */
export type Drawn = { node: (isOld: boolean) => ReactNode; copy?: string; ratio?: number } | 'failed' | undefined

type Props = {
  from: number
  to: number
  /** When the night ends, for its name. */
  morning: number
  /** In the order they came. */
  pictures: FilmPicture[]
  gaps: { from: number; to: number | null }[]
  /** What happened: a stroke over the slider, and its name as the film passes it. */
  happened: { at: number; name: string }[]
  drawn: (id: string) => Drawn
  /** Asks for these, the first ones first. */
  fetch: (ids: string[]) => void
  slip?: ReactNode
}

/** A whole night in 40 seconds: 12 minutes of it in each. */
const SPEED = (8 * HOUR) / 40_000
/** How much of the night a name stays: two seconds of the film. */
const NAMED_FOR = 24 * MINUTE

/** The night as a film, from the pictures that are stored. It waits for a picture that is on its way, and says where there are none. */
export function Film({ from, to, morning, pictures, gaps, happened, drawn, fetch, slip }: Props) {
  const [at, setAt] = useState(from)
  const [isPlaying, setPlaying] = useState(false)
  const now = useRef(from), look = useRef(drawn)
  look.current = drawn
  const placeOf = (time: number) => Math.max(0, pictures.findLastIndex((picture) => picture.at <= time))
  const go = (time: number) => { now.current = time; setAt(time) }

  const place = placeOf(at), picture = pictures[place], shown = drawn(picture.id)
  // Only what is shown, until somebody asks for the film: the rest of a night can be many megabytes.
  useEffect(() => { fetch(isPlaying ? pictures.slice(place).map(({ id }) => id) : [picture.id]) }, [isPlaying, place, pictures])

  useEffect(() => {
    if (!isPlaying) return
    let last = performance.now(), frame = requestAnimationFrame(function run(time) {
      const next = Math.min(to, now.current + Math.max(0, time - last) * SPEED), wanted = pictures[placeOf(next)]
      last = time
      if (look.current(wanted.id) !== undefined) go(next)
      if (now.current >= to) return setPlaying(false)
      frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, pictures, to])

  const gap = gaps.find((one) => at > one.from + MINUTE && at < (one.to ?? Infinity) && (one.to ?? to) - one.from >= LIMIT)
  const passed = happened.findLast((one) => one.at <= at && at - one.at < NAMED_FOR)
  const span = to - from, isOver = at >= to
  return (
    <Frame title="Natta på 40 sekunder" back={{ to: '/natta', label: 'Natta' }} right={<span className="lv-muted">Natt til {dateOf(morning)}</span>} behind={typeof shown === 'object' ? shown.copy : undefined} dim={!!gap} foot={<>
      {slip}
      <button className="lv-btn lv-main" type="button" onClick={() => { if (!isPlaying && isOver) go(from); setPlaying(!isPlaying) }}>{isPlaying ? 'Pause' : isOver ? 'Spill om igjen' : 'Spill av'}</button>
    </>}>
      {shown === 'failed' ? <NoPicture>Får ikke hentet {timeOf(picture.at)}</NoPicture> : !shown ? <PictureWaits>{`Henter ${timeOf(picture.at)}`}</PictureWaits> : (
        <div className="lv-shot" style={shown.ratio ? { '--ratio': shown.ratio } as CSSProperties : undefined}>
          {shown.node(!!gap)}
          {gap && <span className="lv-tag">Ingen bilder {timeOf(gap.from)}–{gap.to ? timeOf(gap.to) : 'nå'}</span>}
        </div>
      )}
      <div className="lv-body">
        <p className="lv-big lv-clock">{timeOf(at)}</p>
        <p className="lv-passed" role="status">{passed ? `${passed.name} ${timeOf(passed.at)}` : '\u00a0'}</p>
        <div className="lv-slides">
          {happened.map((one, i) => <i key={i} className="lv-stroke" style={{ '--at': (one.at - from) / span } as CSSProperties} aria-hidden="true" />)}
          <input className="lv-slider" type="range" aria-label="Tid på natta" aria-valuetext={timeOf(at)} min={0} max={Math.round(span / MINUTE)} step={1} value={Math.round((at - from) / MINUTE)}
            style={{ '--at': (at - from) / span } as CSSProperties} onChange={(event) => { setPlaying(false); go(Math.min(to, from + event.target.valueAsNumber * MINUTE)) }} />
        </div>
        <p className="lv-pair lv-ends"><span>{timeOf(from)}</span><span className="lv-muted">{timeOf(to)}</span></p>
      </div>
    </Frame>
  )
}
