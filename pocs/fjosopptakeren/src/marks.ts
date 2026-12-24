import { useState } from 'react'
import { removeMark, saveMark, type Kind } from './api'
import { unhurried } from './Retry'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored, or not taken back. */
const MARK_PATIENCE = 10_000

/** `kept`: «Angre» did not get through. `id`: once it is stored. `undoing`: it is being taken back. */
export type Tapped = { kind: Kind; at: number; state: 'saving' | 'stored' | 'failed' | 'kept'; id?: number; undoing?: boolean }

/** `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `answered` ends when the last save of it has. */
type Mark = Tapped & { tappedAt: number; answered: Promise<void> }

/** The last mark of each kind. They outlive the page, so a tap after a visit to «Natta» waits for the same answer. */
const last: { [kind in Kind]?: Mark } = {}

async function save(mark: Mark) {
  mark.state = 'saving'
  try {
    const { id } = await saveMark({ data: { kind: mark.kind, at: mark.at }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.id = id
    mark.state = 'stored'
  } catch {
    mark.state = 'failed'
  }
}

const isSame = (one: Tapped | null, other: Tapped) => one?.kind === other.kind && one.at === other.at

/** The marks being taken back. They outlive the page too, and `last` no longer has them. */
const goingBack = new Set<Promise<unknown>>()

function takeBack(id: number) {
  const answer = removeMark({ data: id, signal: AbortSignal.timeout(MARK_PATIENCE) })
  goingBack.add(answer)
  const done = () => goingBack.delete(answer)
  answer.then(done, done)
  return answer
}

/** Ends when no mark is on its way to be stored or taken back, whatever the answers were, and fails when `signal` gives up the wait. */
export const marksAnswered = (signal: AbortSignal) =>
  Promise.race([
    Promise.allSettled([...Object.values(last).map(({ answered }) => answered), ...goingBack]),
    new Promise<never>((_, giveUp) => signal.addEventListener('abort', giveUp)),
  ])

/** Marks a moment with one tap. `bar`: the mark to tell about. `undo`: takes that mark back. `now`: the time a tap gets. */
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
    setBar((shown) => (mark.state === 'failed' || isSame(shown, mark) ? { ...mark } : shown))
  }

  async function undo() {
    if (!bar?.id || bar.undoing) return
    const { kind, id } = bar
    if (last[kind]?.id === id) delete last[kind] // it no longer counts, so a tap from now on is a new mark
    setBar({ ...bar, undoing: true })
    try {
      await unhurried(takeBack(id))
      setBar((shown) => (isSame(shown, bar) ? null : shown))
    } catch {
      setBar({ ...bar, state: 'kept' }) // also from a later mark, as one that is not stored
    }
  }

  return { bar, tap, undo }
}
