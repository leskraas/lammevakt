import { useState } from 'react'
import { saveMark, type Kind, type Picture } from './api'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored. */
const MARK_PATIENCE = 10_000

/** What a tap marks: the time `now` gives, or exactly the time of `picture`, once there is one. */
export type Moment = { now: () => number } | { picture: Picture | undefined }

export type Tapped = { kind: Kind; at: number; state: 'saving' | 'stored' | 'failed' }

/** `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `answered` ends when the last save of it has. */
type Mark = Tapped & { tappedAt: number; answered: Promise<void> }

/** The last mark of each kind made at the time of the tap, and each one made from a picture. They outlive the page, so a tap after a visit to «Natta» waits for the same answer. */
const made = new Map<string, Mark>()

async function save(mark: Mark) {
  mark.state = 'saving'
  try {
    await saveMark({ data: { kind: mark.kind, at: mark.at }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.state = 'stored'
  } catch {
    mark.state = 'failed'
  }
}

/** Marks a moment with one tap, which does nothing without a picture to mark. `bar`: the mark to tell about. */
export function useMarks(moment: Moment) {
  const [bar, setBar] = useState<Tapped | null>(null)

  async function tap(kind: Kind) {
    const fromPicture = 'picture' in moment
    const at = fromPicture ? moment.picture?.receivedAt : moment.now()
    if (at === undefined) return
    const tappedAt = Date.now()
    const key = fromPicture ? `${kind} ${at}` : kind
    let mark = made.get(key)
    // The same picture is the same mark however long after, a tap on «Fjøset» for a minute.
    const same = mark && (fromPicture || Math.abs(tappedAt - mark.tappedAt) < MINUTE) // a clock set back is no new mark for hours
    if (!mark || !same) made.set(key, (mark = { kind, at: Math.round(at), state: 'failed', tappedAt, answered: Promise.resolve() }))
    if (mark.state === 'failed') mark.answered = save(mark)
    setBar({ ...mark })
    await mark.answered
    // One that is not stored takes the bar, also from a later mark of the other kind.
    setBar((shown) => (mark.state === 'failed' || (shown?.kind === kind && shown.at === mark.at) ? { ...mark } : shown))
  }

  return { bar, tap }
}
