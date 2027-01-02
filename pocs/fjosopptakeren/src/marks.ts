import { useSyncExternalStore } from 'react'
import { removeMark, saveMark, type Kind } from './api'
import { LIGHT, shine } from './EdgeLight'
import { lambingsChanged } from './lambings'
import { unhurried } from './Retry'
import { MINUTE } from './times'

/** How long a mark may wait for its answer before it counts as not stored, or not taken back. */
const MARK_PATIENCE = 10_000
/** How long what was stored is told, with «Angre». */
const TOLD_FOR = 9_000

/**
 * `at`: the moment it is about, by the receiver's clock. `exact`: the moment is a picture's. `tappedAt` is by the phone's own clock:
 * what the receiver's says can jump at its first answer. `waiting`: it could not be stored, and is sent again. `answered` ends when the
 * last save of it has. `undone`: «Angre» was tapped, so it no longer counts, whatever became of «Angre». `insteadOf`: the id of such a
 * mark, of the same picture, that this one takes the place of. `key`: this tap's own, so that the lamb it logs is logged once however often it is
 * sent. `joined`: the lambing that lamb is on, when it was under way already.
 */
type Mark = { key: string; joined?: string; kind: Kind; at: number; exact: boolean; tappedAt: number; state: 'saving' | 'stored' | 'waiting'; answered: Promise<void>; id?: number; undone?: boolean; insteadOf?: number }

/** What the strip above the marks tells. `kept`: «Angre» did not get through. `busy`: a mark is being taken back. */
export type Told = { state: 'saving' | 'stored' | 'waiting' | 'kept'; marks: Pick<Mark, 'kind' | 'at' | 'exact' | 'joined'>[]; busy: boolean }

// Everything here outlives the pages, so what waits follows the farmer from one to the next.
// Debt: a mark that waits is lost when the app is closed or loaded again.
/** Every mark of this visit that has not been taken back. */
let all: Mark[] = []
/** The last mark of each kind made at the time of the tap, and each one made from a picture. */
const last = new Map<string, Mark>()
/** The marks sent together, which are told about together. */
let batch: Mark[] = []
let kept: Mark | undefined
const goingBack = new Map<Mark, Promise<unknown>>()
let hides: ReturnType<typeof setTimeout>

/** The marks taken back on this visit. */
let takenBack: Pick<Mark, 'kind' | 'at'>[] = []
const NOTHING = { told: undefined as Told | undefined, stored: [] as number[], takenBack }
let shown = NOTHING
const listeners = new Set<() => void>()
const listen = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

const waiting = () => all.filter(({ state }) => state === 'waiting')

function whatToTell(): Told | undefined {
  if (batch.some(({ state }) => state === 'saving')) return { state: 'saving', marks: batch, busy: false }
  if (waiting().length) return { state: 'waiting', marks: waiting(), busy: false }
  if (kept) return { state: 'kept', marks: [kept], busy: goingBack.has(kept) }
  if (batch.length) return { state: 'stored', marks: batch, busy: goingBack.has(batch[batch.length - 1]) }
}

function tell() {
  shown = { told: whatToTell(), stored: all.filter((mark) => mark.state === 'stored' && (!mark.undone || mark === kept)).map(({ at }) => at), takenBack }
  for (const listener of listeners) listener()
}

/** What to tell about the marks, the moments of those stored on this visit, and those taken back. */
export const useMarks = () => useSyncExternalStore(listen, () => shown, () => NOTHING)

/** «Angre» goes after a while, but not while it is on its way. */
function hideLater() {
  clearTimeout(hides)
  hides = setTimeout(() => {
    if (batch.some((mark) => goingBack.has(mark) || mark.state === 'saving')) return hideLater()
    batch = []
    tell()
  }, TOLD_FOR)
}

async function save(mark: Mark) {
  const { kind, at, key, insteadOf } = mark
  mark.state = 'saving'
  try {
    // A picture's new mark has the moment of the one «Angre» takes back. The save removes that one first, so the new one gets an id that «Angre» never finds, however late.
    const { id, joined } = await saveMark({ data: { kind, at, key, ...(insteadOf && { insteadOf }) }, signal: AbortSignal.timeout(MARK_PATIENCE) })
    mark.id = id
    mark.joined = joined
    if (kind === 'lamb') lambingsChanged()
    mark.state = 'stored'
  } catch {
    mark.state = 'waiting'
  }
  if (!batch.some(({ state }) => state === 'saving') && !waiting().length) {
    shine(LIGHT.stored)
    hideLater()
  }
  tell()
}

/** Sends all that wait, and tells about them together with `mark`, which may be stored already, and what is on its way. */
function send(mark?: Mark) {
  const now = waiting()
  const before = batch.some(({ state }) => state === 'saving') ? batch : []
  batch = all.filter((one) => one !== mark && (now.includes(one) || before.includes(one)))
  if (mark) batch.push(mark) // the one just tapped is the one «Angre» takes back, also when it was made first
  for (const one of now) one.answered = save(one)
  if (!now.length) hideLater()
  tell()
}

/** «Prøv igjen»: sends the marks that wait. */
export const sendWaiting = () => { if (waiting().length) send() }

const isSame = (one: Mark, other: Mark) => one.kind === other.kind && one.at === other.at

/** Marks a moment with one tap: `at`, which is a picture's own time when `exact`. `lambs`: how many there were when the button was tapped, since the next one is another lamb, however soon. */
export function mark(kind: Kind, at: number, exact = false, lambs = 0) {
  const tappedAt = Date.now()
  const place = exact ? `${kind} ${at}` : `${kind} ${lambs}`
  const before = last.get(place)
  // The same picture is the same mark however long after, a tap on «Fjøset» for a minute. A clock set back is no new mark for hours.
  if (before && !before.undone && (exact || Math.abs(tappedAt - before.tappedAt) < MINUTE)) return send(before)
  const mine: Mark = { key: crypto.randomUUID(), kind, at: Math.round(at), exact, tappedAt, state: 'waiting', answered: Promise.resolve(), insteadOf: exact && before?.undone ? before.id : undefined }
  last.set(place, mine)
  all.push(mine)
  if (kept && isSame(kept, mine)) kept = undefined // it is wanted after all
  send(mine)
}

/** Takes back the mark the strip offers to: the last one stored, or the one that is kept. */
export async function undo() {
  const mine = shown.told?.state === 'kept' ? kept : batch[batch.length - 1]
  if (!mine?.id || goingBack.has(mine)) return
  mine.undone = true // a tap from now on is a new mark
  const answer = removeMark({ data: mine.id, signal: AbortSignal.timeout(MARK_PATIENCE) })
  goingBack.set(mine, answer)
  tell()
  try {
    await unhurried(answer)
    if (mine.kind === 'lamb') {
      for (const one of all) one.joined = undefined // one that was «Lam 2» may be the first now
      lambingsChanged()
    }
    if (kept === mine) kept = undefined
  } catch {
    if (!all.some((one) => one !== mine && !one.undone && isSame(one, mine))) kept = mine // marked again, the picture's mark is wanted
  }
  goingBack.delete(mine)
  if (kept !== mine) {
    all = all.filter((one) => one !== mine)
    takenBack = [...takenBack, mine]
  }
  if (batch.includes(mine)) batch = []
  tell()
}

/** A mark made on this visit that was removed on «Merkinger», by the id it had. */
const removed = new Map<number, Mark>()
/** «Fjern» on «Merkinger» has taken a mark away, or «Angre» there has put it back: the strokes and the buttons elsewhere follow. */
export function listChanged({ id, kind, at }: { id: number; kind: Kind; at: number }, isBack: boolean) {
  const isIt = (one: Pick<Mark, 'kind' | 'at'>) => one.kind === kind && one.at === at
  if (isBack) {
    takenBack = takenBack.filter((one) => !isIt(one))
    const mine = removed.get(id)
    if (mine) {
      mine.undone = false
      all.push(mine)
      removed.delete(id)
    }
  } else {
    takenBack = [...takenBack, { kind, at }]
    const mine = all.find((one) => one.id === id)
    if (mine) {
      mine.undone = true // the same picture can be marked anew
      all = all.filter((one) => one !== mine)
      removed.set(id, mine)
    }
    batch = batch.filter((one) => one !== mine)
    if (kept === mine) kept = undefined
  }
  if (kind === 'lamb') lambingsChanged()
  tell()
}

/** Ends when no mark is on its way to be stored or taken back, whatever the answers were, and fails when `signal` gives up the wait. */
export const marksAnswered = (signal: AbortSignal) =>
  Promise.race([
    Promise.allSettled([...all.map(({ answered }) => answered), ...goingBack.values()]),
    new Promise<never>((_, giveUp) => signal.addEventListener('abort', giveUp)),
  ])
