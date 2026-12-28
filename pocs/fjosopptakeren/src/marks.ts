import { useState } from 'react'
import { removeMark, saveMark, type Kind, type Picture } from './api'
import { unhurried } from './Retry'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored, or not taken back. */
const MARK_PATIENCE = 10_000

/** What a tap marks: the time `now` gives, or exactly the time of `picture`, once there is one. */
export type Moment = { now: () => number } | { picture: Picture | undefined }

/** `kept`: «Angre» did not get through. `id`: once it is stored. `undoing`: it is being taken back. */
export type Tapped = { kind: Kind; at: number; state: 'saving' | 'stored' | 'failed' | 'kept'; id?: number; undoing?: boolean }

/**
 * `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `answered` ends when the last save of it has.
 * `undone`: «Angre» was tapped, so it no longer counts, whatever became of «Angre». `insteadOf`: the id of such a mark, of the same picture, that this one takes the place of.
 */
type Mark = Tapped & { tappedAt: number; answered: Promise<void>; undone?: boolean; insteadOf?: number }

/** The last mark of each kind made at the time of the tap, and each one made from a picture. They outlive the page, so a tap after a visit to «Natta» waits for the same answer. */
const made = new Map<string, Mark>()

async function save(mark: Mark) {
  const { kind, at, insteadOf } = mark
  mark.state = 'saving'
  try {
    // A picture's new mark has the moment of the one «Angre» takes back. The save removes that one first, so the new one gets an id that «Angre» never finds, however late.
    const { id } = await saveMark({ data: { kind, at, ...(insteadOf && { insteadOf }) }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.id = id
    mark.state = 'stored'
  } catch {
    mark.state = 'failed'
  }
}

const isSame = (one: Tapped | null, other: Tapped) => one?.kind === other.kind && one.at === other.at

/** The marks being taken back. They outlive the page too, and may be gone from `made`. */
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
    Promise.allSettled([...Array.from(made.values(), ({ answered }) => answered), ...goingBack]),
    new Promise<never>((_, giveUp) => signal.addEventListener('abort', giveUp)),
  ])

/** Marks a moment with one tap, which does nothing without a picture to mark. `bar`: the mark to tell about. `undo`: takes that mark back. */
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
    const same = mark && !mark.undone && (fromPicture || Math.abs(tappedAt - mark.tappedAt) < MINUTE) // a clock set back is no new mark for hours
    if (!mark || !same) made.set(key, (mark = { kind, at: Math.round(at), state: 'failed', tappedAt, answered: Promise.resolve(), insteadOf: fromPicture && mark?.undone ? mark.id : undefined }))
    if (mark.state === 'failed') mark.answered = save(mark)
    setBar({ ...mark })
    await mark.answered
    // One that is not stored takes the bar, also from a later mark of the other kind.
    setBar((shown) => (mark.state === 'failed' || isSame(shown, mark) ? { ...mark } : shown))
  }

  async function undo() {
    if (!bar?.id || bar.undoing) return
    const { id } = bar
    for (const mark of made.values()) if (mark.id === id) mark.undone = true // a tap from now on is a new mark
    setBar({ ...bar, undoing: true })
    try {
      await unhurried(takeBack(id))
      setBar((shown) => (shown?.id === id ? null : shown)) // not a new mark of the same picture
    } catch {
      // Takes the bar also from a later mark, as one that is not stored. But marked again, the picture's mark is wanted after all.
      const isWanted = [...made.values()].some((mark) => !mark.undone && isSame(bar, mark))
      setBar((shown) => (isWanted ? shown : { ...bar, state: 'kept' }))
    }
  }

  return { bar, tap, undo }
}
