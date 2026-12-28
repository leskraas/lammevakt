import { memo, type ReactNode } from 'react'
import { dateAndTimeOf, hourOf, HOUR, MINUTE, TEN, timeOf } from './times'

type Gap = { from: number; to?: number }
type Stroke = 'seen' | 'gap' | 'now' | 'mark' | 'unknown'
const COUNT = 48

/** One stroke for each ten minutes of the last eight hours. A gap is never rounded in our favour. */
function strokes(now: number, gaps: Gap[], marks: number[], first: number): Stroke[] {
  const start = Math.floor(now / TEN) * TEN - (COUNT - 1) * TEN
  return Array.from({ length: COUNT }, (_, i) => {
    const from = start + i * TEN, to = from + TEN
    if (gaps.some((gap) => gap.to === undefined && to > gap.from + MINUTE)) return 'now'
    if (marks.some((at) => at >= from && at < to)) return 'mark'
    return to <= first || gaps.some((gap) => Math.min(gap.to ?? now, to) - Math.max(gap.from, from) > TEN / 2) ? 'gap' : 'seen'
  })
}

const SHAPES = {
  seen: (x: number) => <rect x={x} y="12" width="4" height="20" rx="2" />,
  gap: (x: number) => <rect x={x - 0.5} y="20.5" width="5" height="3.4" rx="1.7" className="lv-dot" />,
  mark: (x: number) => <rect x={x - 1} y="1" width="6" height="42" rx="3" className="lv-tall" />,
  now: (x: number) => <rect x={x - 1} y="13" width="6" height="18" rx="3" className="lv-open" />,
  unknown: (x: number) => <rect x={x} y="12" width="4" height="20" rx="2" className="lv-unknown" />,
}

/** What the card says of the gaps from the last eight hours. */
function wordsOf(now: number, gaps: Gap[]) {
  const over = gaps.filter((gap) => (gap.to ?? now) - gap.from >= TEN)
  if (!over.length) return 'Ingen hull over 10 min'
  if (over.length > 1) return `${over.length} hull over 10 min`
  const [{ from, to }] = over
  return to ? `Hull ${timeOf(from)}–${timeOf(to)}` : `Hull fra ${(from < now - 24 * HOUR ? dateAndTimeOf : timeOf)(from)}`
}

type Props = {
  now: number
  /** Missing until they are known: then the card stands with its hours and nothing said. */
  gaps?: Gap[]
  marks: number[]
  /** When the first picture ever came, if that was in these hours. */
  first?: number
  /** What the card says instead: when nothing comes any more, that matters more than the gaps. */
  title?: ReactNode
}

/** The last eight hours: whether pictures came, and the farmer's marks. The words above say the same. */
export const Strip = memo(({ now, gaps, marks, first = -Infinity, title }: Props) => {
  const start = Math.floor(now / TEN) * TEN - (COUNT - 1) * TEN
  const mine = gaps?.filter((gap) => (gap.to ?? now) > start) // Natta has the gaps of a whole day
  const all = mine ? strokes(now, mine, marks, first) : Array<Stroke>(COUNT).fill('unknown')
  return (
    <div className="lv-glass" aria-busy={!gaps || undefined}>
      <p className="lv-pair">{title ? <b>{title}</b> : <><b>{mine ? wordsOf(now, mine) : '\u00a0'}</b><span className="lv-muted">siste 8 timer</span></>}</p>
      <svg className="lv-strokes" viewBox="0 0 480 44" preserveAspectRatio="none" role="img" aria-label={mine ? 'Bilder de siste åtte timene' : 'Henter de siste åtte timene'}>
        {all.map((kind, i) => <g key={i}>{SHAPES[kind](i * 10 + 3)}</g>)}
      </svg>
      <p className="lv-hours" aria-hidden="true">{[0, 2, 4, 6].map((h) => <span key={h}>{hourOf(start + h * HOUR)}</span>)}<span>nå</span></p>
    </div>
  )
})
