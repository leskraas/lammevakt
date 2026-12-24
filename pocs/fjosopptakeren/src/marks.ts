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

/** `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `answered` ends when the last save of it has. */
type Mark = Tapped & { tappedAt: number; answered: Promise<void> }

/** The last mark of each kind made at the time of the tap, and each one made from a picture. They outlive the page, so a tap after a visit to «Natta» waits for the same answer. */
const made = new Map<string, Mark>()

/** The «Angre» on its way for each kind and moment. */
const removals = new Map<string, Promise<unknown>>()
const momentOf = ({ kind, at }: Tapped) => `${kind} ${at}`

async function save(mark: Mark) {
  mark.state = 'saving'
  // A picture can be marked again while its mark is taken back. Saved before that is done, it would be the old mark, and go with it.
  await removals.get(momentOf(mark))?.catch(() => {})
  try {
    const { id } = await saveMark({ data: { kind: mark.kind, at: mark.at }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.id = id
    mark.state = 'stored'
  } catch {
    mark.state = 'failed'
  }
}

const isSame = (one: Tapped | null, other: Tapped) => one?.kind === other.kind && one.at === other.at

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
    const same = mark && (fromPicture || Math.abs(tappedAt - mark.tappedAt) < MINUTE) // a clock set back is no new mark for hours
    if (!mark || !same) made.set(key, (mark = { kind, at: Math.round(at), state: 'failed', tappedAt, answered: Promise.resolve() }))
    if (mark.state === 'failed') mark.answered = save(mark)
    setBar({ ...mark })
    await mark.answered
    // One that is not stored takes the bar, also from a later mark of the other kind.
    setBar((shown) => (mark.state === 'failed' || isSame(shown, mark) ? { ...mark } : shown))
  }

  async function undo() {
    if (!bar?.id || bar.undoing) return
    const { id } = bar
    for (const [key, mark] of made) if (mark.id === id) made.delete(key) // it no longer counts, so a tap from now on is a new mark
    setBar({ ...bar, undoing: true })
    const removal = removeMark({ data: id, signal: AbortSignal.timeout(MARK_PATIENCE) })
    removals.set(momentOf(bar), removal)
    try {
      await unhurried(removal)
      setBar((shown) => (shown?.id === id ? null : shown)) // not a new mark of the same picture
    } catch {
      setBar({ ...bar, state: 'kept' }) // also from a later mark, as one that is not stored
    }
  }

  return { bar, tap, undo }
}
