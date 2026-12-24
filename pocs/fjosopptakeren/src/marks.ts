import { useState } from 'react'
import { saveMark, type Kind } from './api'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored. */
const MARK_PATIENCE = 10_000

export type Tapped = { kind: Kind; at: number; state: 'saving' | 'stored' | 'failed' }

/** `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `answered` ends when the last save of it has. */
type Mark = Tapped & { tappedAt: number; answered: Promise<void> }

/** The last mark of each kind. They outlive the page, so a tap after a visit to «Natta» waits for the same answer. */
const last: { [kind in Kind]?: Mark } = {}

async function save(mark: Mark) {
  mark.state = 'saving'
  try {
    await saveMark({ data: { kind: mark.kind, at: mark.at }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.state = 'stored'
  } catch {
    mark.state = 'failed'
  }
}

/** Ends when no mark is on its way to be stored, and fails when `signal` gives up the wait. */
export const marksAnswered = (signal: AbortSignal) =>
  Promise.race([
    Promise.all(Object.values(last).map(({ answered }) => answered)),
    new Promise<never>((_, giveUp) => signal.addEventListener('abort', giveUp)),
  ])

/** Marks a moment with one tap. `bar`: the mark to tell about. `now`: the time a tap gets. */
export function useMarks(now: () => number) {
  const [bar, setBar] = useState<Tapped | null>(null)

  async function tap(kind: Kind) {
    const tappedAt = Date.now()
    let mark = last[kind]
    const same = mark && Math.abs(tappedAt - mark.tappedAt) < MINUTE // a clock set back is no new mark for hours
    if (!mark || !same) mark = last[kind] = { kind, at: Math.round(now()), state: 'failed', tappedAt, answered: Promise.resolve() }
    if (mark.state === 'failed') mark.answered = save(mark)
    setBar({ ...mark })
    await mark.answered
    // One that is not stored takes the bar, also from a later mark of the other kind.
    setBar((shown) => (mark.state === 'failed' || (shown?.kind === kind && shown.at === mark.at) ? { ...mark } : shown))
  }

  return { bar, tap }
}
