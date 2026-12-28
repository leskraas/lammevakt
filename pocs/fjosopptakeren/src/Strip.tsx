import { hourOf, HOUR, MINUTE, TEN, timeOf } from './times'

type Gap = { from: number; to?: number }
type Stroke = 'seen' | 'gap' | 'now' | 'mark'
const COUNT = 48

/** One stroke for each ten minutes of the last eight hours. A gap is never rounded in our favour. */
function strokes(now: number, gaps: Gap[], marks: number[]): Stroke[] {
  const first = Math.floor(now / TEN) * TEN - (COUNT - 1) * TEN
  return Array.from({ length: COUNT }, (_, i) => {
    const from = first + i * TEN, to = from + TEN
    if (gaps.some((gap) => gap.to === undefined && to > gap.from + MINUTE)) return 'now'
    if (marks.some((at) => at >= from && at < to)) return 'mark'
    return gaps.some((gap) => Math.min(gap.to ?? now, to) - Math.max(gap.from, from) > TEN / 2) ? 'gap' : 'seen'
  })
}

const SHAPES = {
  seen: (x: number) => <rect x={x} y="12" width="4" height="20" rx="2" />,
  gap: (x: number) => <rect x={x - 0.5} y="20.5" width="5" height="3.4" rx="1.7" className="lv-dot" />,
  mark: (x: number) => <rect x={x - 1} y="1" width="6" height="42" rx="3" className="lv-tall" />,
  now: (x: number) => <rect x={x - 1} y="13" width="6" height="18" rx="3" className="lv-open" />,
}

/** The last eight hours: whether pictures came, and the farmer's marks. The words above say the same. */
export function Strip({ now, gaps, marks }: { now: number; gaps: Gap[]; marks: number[] }) {
  const all = strokes(now, gaps, marks)
  const over = gaps.filter((gap) => (gap.to ?? now) - gap.from >= TEN)
  const words = over.length > 1 ? `${over.length} hull over 10 min` : over.length ? (over[0].to ? `Hull ${timeOf(over[0].from)}–${timeOf(over[0].to)}` : `Hull fra ${timeOf(over[0].from)}`) : 'Ingen hull over 10 min'
  const first = Math.floor(now / TEN) * TEN - (COUNT - 1) * TEN
  return (
    <div className="lv-glass">
      <p className="lv-pair"><b>{words}</b><span className="lv-muted">siste 8 timer</span></p>
      <svg className="lv-strokes" viewBox="0 0 480 44" preserveAspectRatio="none" role="img" aria-label="Bilder de siste åtte timene">
        {all.map((kind, i) => <g key={i}>{SHAPES[kind](i * 10 + 3)}</g>)}
      </svg>
      <p className="lv-hours" aria-hidden="true">{[0, 2, 4, 6].map((h) => <span key={h}>{hourOf(first + h * HOUR)}</span>)}<span>nå</span></p>
    </div>
  )
}
