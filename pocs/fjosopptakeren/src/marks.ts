import { useState } from 'react'
import { saveMark, type Kind } from './api'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored. */
const PATIENCE = 10_000

export type Tapped = { kind: Kind; at: number; state: 'saving' | 'stored' | 'failed' }

/** The last mark of each kind, and when it was tapped by the phone's own clock: what the receiver's says can jump at its first answer. */
const last: { [kind in Kind]?: Tapped & { tappedAt: number } } = {}

/** Marks a moment with one tap. `bar`: the mark to tell about. `now`: the time a tap gets. */
export function useMarks(now: () => number) {
  const [bar, setBar] = useState<Tapped | null>(null)

  async function tap(kind: Kind) {
    const tappedAt = Date.now()
    let mark = last[kind]
    const same = mark && Math.abs(tappedAt - mark.tappedAt) < MINUTE // a clock set back is no new mark for hours
    if (!mark || !same) mark = last[kind] = { kind, at: Math.round(now()), state: 'failed', tappedAt }
    const isSent = mark.state !== 'failed'
    if (!isSent) mark.state = 'saving'
    setBar({ ...mark })
    if (isSent) return
    try {
      await saveMark({ data: { kind, at: mark.at }, signal: AbortSignal.timeout(PATIENCE) })
      mark.state = 'stored'
    } catch {
      mark.state = 'failed'
    }
    // One that is not stored takes the bar, also from a later mark of the other kind.
    setBar((shown) => (mark.state === 'failed' || (shown?.kind === kind && shown.at === mark.at) ? { ...mark } : shown))
  }

  return { bar, tap }
}
