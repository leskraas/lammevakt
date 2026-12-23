import type { Gap } from './api'
import { HOUR, hourOf } from './times'

type Piece = { kind: 'lv-seen' | 'lv-hole' | 'lv-blind'; from: number; to: number }

/** The 24 hours up to `now`, oldest on the left, with each gap at its true place. `first`: when the camera's first picture ever came, if that was in these hours. */
export function DayLine({ now, gaps, first, label }: { now: number; gaps: Gap[]; first?: number; label: string }) {
  const start = now - 24 * HOUR
  const place = (at: number) => `${((at - start) / (24 * HOUR)) * 100}%`

  const pieces: Piece[] = []
  if (first) pieces.push({ kind: 'lv-hole', from: start, to: first })
  let seenFrom = first ?? start
  for (const { from, to } of gaps.toReversed()) {
    if (from >= start) pieces.push({ kind: 'lv-seen', from: seenFrom, to: from })
    pieces.push({ kind: to ? 'lv-hole' : 'lv-blind', from: Math.max(from, start), to: to ?? now })
    seenFrom = to ?? Infinity
  }
  if (seenFrom <= now) pieces.push({ kind: 'lv-seen', from: seenFrom, to: now })

  const hours = Array.from({ length: 24 }, (_, i) => (Math.floor(now / HOUR) - i) * HOUR).filter((at) => Number(hourOf(at)) % 6 === 0)
  return (
    <>
      <div className="lv-dayline" role="img" aria-label={label}>
        {pieces.map(({ kind, from, to }) => <span className={kind} key={`${kind} ${from}`} style={{ left: kind === 'lv-blind' ? undefined : place(from), width: place(start + to - from) }} />)}
      </div>
      <div className="lv-ends" aria-hidden="true">
        {hours.map((at) => <span key={at} style={{ left: place(at) }}>{hourOf(at)}</span>)}
      </div>
    </>
  )
}
