import { memo } from 'react'
import { clockTime, hourOf, HOUR, MINUTE, TEN, timeOf } from './times'

/** `to` is missing or null while it goes on. */
type Gap = { from: number; to?: number | null }
type Stroke = 'seen' | 'gap' | 'now' | 'mark'
const COUNT = 48

/** When the first of the strokes begins. */
const beginOf = (now: number) => Math.floor(now / TEN) * TEN - (COUNT - 1) * TEN

/** One stroke for each ten minutes of the last eight hours. A gap is never rounded in our favour, and before `first` nobody knows. */
function strokes(now: number, gaps: Gap[], marks: number[], first = 0): Stroke[] {
  return Array.from({ length: COUNT }, (_, i) => {
    const from = beginOf(now) + i * TEN, to = from + TEN
    if (gaps.some((gap) => gap.to == null && to > gap.from + MINUTE)) return 'now'
    if (marks.some((at) => at >= from && at < to)) return 'mark'
    if (to <= first) return 'gap'
    return gaps.some((gap) => Math.min(gap.to ?? now, to) - Math.max(gap.from, from) > TEN / 2) ? 'gap' : 'seen'
  })
}

const SHAPES = {
  seen: (x: number) => <rect x={x} y="12" width="4" height="20" rx="2" />,
  gap: (x: number) => <rect x={x - 0.5} y="20.5" width="5" height="3.4" rx="1.7" className="lv-dot" />,
  mark: (x: number) => <rect x={x - 1} y="1" width="6" height="42" rx="3" className="lv-tall" />,
  now: (x: number) => <rect x={x - 1} y="13" width="6" height="18" rx="3" className="lv-open" />,
}

function gapWords(now: number, gaps: Gap[]) {
  const over = gaps.filter((gap) => (gap.to ?? now) - gap.from >= TEN && (gap.to ?? now) > beginOf(now))
  if (!over.length) return 'Ingen hull over 10 min'
  if (over.length > 1) return `${over.length} hull over 10 min`
  const [{ from, to }] = over
  const began = clockTime(from, now - from) // it can have begun long before the strip
  return to == null ? `Hull fra ${began}` : `Hull ${began}–${timeOf(to)}`
}

type Props = {
  now: number
  gaps: Gap[]
  marks: number[]
  /** When the camera's first picture ever came. */
  first?: number
  /** What stands on top instead of the gaps, such as whether an alert has been sent. */
  words?: string
}

/** The last eight hours: whether pictures came, and the farmer's marks. The words above say the same. */
export const Strip = memo(({ now, gaps, marks, first, words }: Props) => (
  <div className="lv-glass lv-strip">
    <p className="lv-pair"><b>{words ?? gapWords(now, gaps)}</b>{!words && <span className="lv-muted">siste 8 timer</span>}</p>
    <svg className="lv-strokes" viewBox="0 0 480 44" preserveAspectRatio="none" role="img" aria-label={`Bilder de siste åtte timene. ${gapWords(now, gaps)}`}>
      {strokes(now, gaps, marks, first).map((kind, i) => <g key={i}>{SHAPES[kind](i * 10 + 3)}</g>)}
    </svg>
    <p className="lv-hours" aria-hidden="true">{[0, 2, 4, 6].map((h) => <span key={h}>{hourOf(beginOf(now) + h * HOUR)}</span>)}<span>nå</span></p>
  </div>
))

/** The strip's place until the hours are here. */
export const StripWaits = ({ children }: { children?: string }) => <div className="lv-glass lv-strip lv-strip-waits" role={children && 'status'}>{children}</div>
