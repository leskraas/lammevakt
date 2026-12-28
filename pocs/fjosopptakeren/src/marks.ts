import { glow, LIGHT } from './EdgeLight'
import { removeMark, saveMark, type Kind } from './api'
import { unhurried } from './Retry'
import { makeStore } from './store'
import { MINUTE, timeOf, timeWithSecondsOf } from './times'

/** How long a mark may wait for its answer before it counts as not stored, or not taken back. */
const MARK_PATIENCE = 10_000
/** How long the strip says what was stored, with «Angre». */
const SAID_FOR = 9_000

/** What a tap marks: this moment by the receiver's clock, or exactly the time of a picture. */
export type Moment = { at: number; ofPicture: boolean }

/**
 * `tappedAt` is by the phone's own clock: what the receiver's says can jump at its first answer. `id`: once it is stored.
 * `undone`: «Angre» was tapped, so it no longer counts, whatever became of «Angre». `insteadOf`: the id of such a mark, of the same picture, that this one takes the place of.
 */
type Mark = Moment & { kind: Kind; tappedAt: number; state: 'saving' | 'stored' | 'failed'; id?: number; undone?: boolean; insteadOf?: number }

/** What the strip above the marks says. `names`: «Lam født 03:12 og Måtte hjelpe 03:14». `busy`: its button waits for an answer. */
export type Said = { names: string; state: 'saving' | 'stored' | 'unsaved' | 'kept'; busy: boolean }

// Debt: a mark that waits is lost when the app is closed or loaded again. It says so on every page until it is stored.
/** The last mark of each kind made at the time of the tap, and each one made from a picture. They outlive the page, as everything here does. */
const made = new Map<string, Mark>()
/** The marks the strip tells about, in the order they were tapped: those that wait, or those stored last. */
let shown: Mark[] = []
/** The one «Angre» did not get through for. */
let kept: Mark | undefined
let isRetrying = false
/** Those «Angre» is on its way for. */
const undoing = new Set<Mark>()
let forgetting: ReturnType<typeof setTimeout> | undefined
/** The questions on their way, to store or to take back. */
const onTheirWay = new Set<Promise<unknown>>()

const strip = makeStore<Said | null>(null)
export const useStrip = strip.use

/** The moments of the marks this phone knows of, for the strip of hours. */
const known = makeStore<ReadonlyMap<number, number>>(new Map())
export const useKnownMarks = () => [...known.use().values()]
export const learnMarks = (all: { id: number; at: number }[]) => known.set(new Map(all.map(({ id, at }) => [id, at])))
function know(id: number, at?: number) {
  const next = new Map(known.get())
  if (at === undefined) next.delete(id)
  else next.set(id, at)
  known.set(next)
}

/** What each kind of mark is called once it is made. */
export const SAID = { helped: 'Måtte hjelpe', lamb: 'Lam født' }
const nameOf = ({ kind, at, ofPicture }: Mark) => `${SAID[kind]} ${(ofPicture ? timeWithSecondsOf : timeOf)(at)}`
const list = new Intl.ListFormat('nb', { type: 'conjunction' })
const namesOf = (marks: Mark[]) => list.format(marks.map(nameOf))

function say() {
  const waiting = shown.filter(({ state }) => state === 'failed')
  const isSaving = shown.some(({ state }) => state === 'saving')
  if (isRetrying || (waiting.length && !isSaving)) strip.set({ names: namesOf(isRetrying ? shown : waiting), state: 'unsaved', busy: isRetrying })
  else if (isSaving) strip.set({ names: namesOf(shown), state: 'saving', busy: false })
  else if (shown.length) strip.set({ names: namesOf(shown), state: 'stored', busy: undoing.has(shown.at(-1)!) })
  else if (kept) strip.set({ names: nameOf(kept), state: 'kept', busy: undoing.has(kept) })
  else strip.set(null)
}

/** The strip goes by itself, but not while «Angre» waits for its answer. */
function sayForAWhile() {
  clearTimeout(forgetting)
  forgetting = setTimeout(() => {
    if (undoing.has(shown.at(-1)!) || shown.some(({ state }) => state !== 'stored')) return
    shown = []
    say()
  }, SAID_FOR)
  say()
}

function ask<T>(question: (signal: AbortSignal) => Promise<T>) {
  const answer = question(AbortSignal.timeout(MARK_PATIENCE))
  onTheirWay.add(answer)
  const done = () => void onTheirWay.delete(answer)
  answer.then(done, done)
  return answer
}

async function save(mark: Mark) {
  const { kind, at, insteadOf } = mark
  mark.state = 'saving'
  try {
    // A picture's new mark has the moment of the one «Angre» takes back. The save removes that one first, so the new one gets an id that «Angre» never finds, however late.
    const { id } = await ask((signal) => saveMark({ data: { kind, at, ...(insteadOf && { insteadOf }) }, signal }))
    mark.id = id
    mark.state = 'stored'
    if (!mark.undone) know(id, at)
  } catch {
    mark.state = 'failed'
  }
}

/** Sends every mark that waits, each with its own moment. */
async function sendWaiting() {
  const sent = shown.filter(({ state }) => state === 'failed').map(save)
  if (!sent.length) return
  clearTimeout(forgetting)
  say()
  await (isRetrying ? unhurried(Promise.all(sent)) : Promise.all(sent))
  if (shown.some(({ state }) => state !== 'stored')) return
  isRetrying = false
  glow(LIGHT.stored)
  sayForAWhile()
}

/** Marks a moment with one tap. */
export async function tap(kind: Kind, { at, ofPicture }: Moment) {
  const tappedAt = Date.now()
  const key = ofPicture ? `${kind} ${at}` : kind
  const last = made.get(key)
  // The same picture is the same mark however long after, a tap on «Fjøset» for a minute.
  const isSame = last && !last.undone && (ofPicture || Math.abs(tappedAt - last.tappedAt) < MINUTE) // a clock set back is no new mark for hours
  const mark: Mark = isSame ? last : { kind, at: Math.round(at), ofPicture, tappedAt, state: 'failed', insteadOf: ofPicture && last?.undone ? last.id : undefined }
  made.set(key, mark)
  if (kept && kept.kind === mark.kind && kept.at === mark.at) kept = undefined // it is wanted after all
  shown = [...shown.filter((one) => one !== mark && one.state !== 'stored'), mark]
  if (mark.state === 'stored' && shown.length === 1) sayForAWhile() // there already
  await sendWaiting()
  say()
}

/** «Prøv igjen» on the marks that wait. */
export async function retryWaiting() {
  if (isRetrying) return
  isRetrying = true
  await sendWaiting()
  isRetrying = false
  say()
}

/** «Angre»: takes back the last one the strip tells about, or tries again to. */
export async function undo() {
  const mark = shown.at(-1) ?? kept
  if (!mark?.id || undoing.has(mark)) return
  const { id } = mark
  mark.undone = true // a tap from now on is a new mark
  undoing.add(mark)
  say()
  const isGone = await unhurried(ask((signal) => removeMark({ data: id, signal }))).then(() => true, () => false)
  undoing.delete(mark)
  if (isGone) {
    know(id)
    if (kept === mark) kept = undefined
    if (shown.includes(mark)) shown = shown.filter((one) => one !== mark)
  } else if (![...made.values()].some((one) => !one.undone && one.kind === mark.kind && one.at === mark.at)) { // else it is marked again, and wanted after all
    kept = mark
    if (shown.every(({ state }) => state === 'stored')) shown = []
  }
  if (shown.length && shown.every(({ state }) => state === 'stored')) sayForAWhile() // those stored together with it
  else say()
}

/** Ends when no mark is on its way to be stored or taken back, whatever the answers were, and fails when `signal` gives up the wait. */
export const marksAnswered = (signal: AbortSignal) =>
  Promise.race([
    Promise.allSettled(onTheirWay),
    new Promise<never>((_, giveUp) => signal.addEventListener('abort', giveUp)),
  ])
