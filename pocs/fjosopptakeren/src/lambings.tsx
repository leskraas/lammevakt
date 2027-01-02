import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { act, newest, sayOfNote, type Act, type Picture, type UnderWay } from './api'
import { reading } from './clock'
import { LIGHT, shine } from './EdgeLight'
import { stepName, type Born, type Shown } from './lambing'
import { Slip } from './parts'
import { unhurried } from './Retry'
import type { Log } from './words'
import { MINUTE, PATIENCE, timeOf } from './times'

/** How long an action may take before it counts as not stored. */
const ACT_PATIENCE = 12_000
/** How long what was done is told, with «Angre». */
const TOLD_FOR = 9_000
const ASK_EVERY = 5_000

/** What the strip tells of the last thing done to a lambing. */
/** `isNot`: nothing was stored. */
type Said = { isNot?: boolean; text: string; fact?: string; undo?: () => void; again?: () => void; busy?: boolean; saving?: boolean }

// It outlives the pages, so «Angre» follows from the lambing to «Fjøset».
let underWay: UnderWay | undefined
/** The receiver knows when the next alert is due. It does once it has told of the lambings as they are now. */
let isReady = true
/** Every lamb of the camera's this phone has heard of, so that «Angre» is no new one. */
const known = new Set<string>()
let said: Said | undefined
/** Rises when a lambing may have changed, so that an open page asks for it again. */
let changes = 0
let hides: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()
const changed = () => { for (const listener of listeners) listener() }
const listen = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

/** Takes what was heard, unless something newer is known: the receiver can be a moment behind the app. */
function hear(heard: UnderWay) {
  const wasReady = isReady
  isReady = heard.isReady ?? (isReady || heard.number >= (underWay?.number ?? 0))
  if (isReady !== wasReady) changed()
  if (underWay && heard.number <= underWay.number) return
  const fresh = heard.lambings.flatMap(({ seen }) => (seen && !known.has(seen) ? [seen] : []))
  if (underWay && fresh.length) shine(LIGHT.lamb) // never for one that was there when the page was opened
  for (const key of fresh) known.add(key)
  underWay = heard
  changes++
  changed()
}

function tell(what: Said | undefined) {
  clearTimeout(hides)
  said = what
  if (what && !what.again && !what.saving) hides = setTimeout(tell, TOLD_FOR, undefined)
  changed()
}

const NONE: Shown[] = []
/** The lambings under way, the last one logged on first. `heard`: what the receiver said just now. */
export function useLambings(heard?: UnderWay) {
  useEffect(() => { if (heard) hear(heard) }, [heard])
  return useSyncExternalStore(listen, () => underWay?.lambings ?? NONE, () => NONE)
}

/** A mark has logged a lamb, or taken one back. */
export const lambingsChanged = () => { changes++; changed() }
export const useChanges = () => useSyncExternalStore(listen, () => changes, () => 0)

/** The strip about what was last done to a lambing, or nothing. */
export function useLambingSlip() {
  const now = useSyncExternalStore(listen, () => said, () => undefined)
  return now && <Slip text={now.text} fact={now.fact} isNot={now.isNot} busy={now.busy} saving={now.saving} onUndo={now.undo} onAgain={now.again} />
}

/** Says for a screen reader what the strip says, on every page. */
export function LambingsSaid() {
  const now = useSyncExternalStore(listen, () => said, () => undefined)
  return <p className="heard" role="status">{now && !now.busy && `${now.saving ? 'Lagrer: ' : ''}${now.text}${now.fact ? `, ${now.fact}` : ''}`}</p>
}

let busy = false
/** `failed`: what to say when it is not stored. `done`: what to tell when it is. `isNew`: something is stored that was not there, so the strip says so at once and the edge lights up; never for «Angre». */
type Telling = { failed: string; done?: Said | ((answer: Answer) => Said); isNew?: boolean; /** What it says while it is stored, when `done` rests on the answer. */ saving?: string; /** What to tell when a rule says no. */ refused?: Said }
type Answer = Awaited<ReturnType<typeof act>>
/** Runs an action, and tells what became of it, with «Prøv igjen» when it is not stored. Gives the id of the lambing it was about, or nothing when it failed. */
async function run(asked: Act, telling: Telling): Promise<{ lambing?: number } | undefined> {
  if (busy) return
  busy = true
  const { failed, done, isNew, saving = typeof done === 'object' ? done.text : undefined, refused } = telling
  if (isNew && saving) tell({ text: saving, saving: true })
  else if (said) { said = { ...said, busy: true }; changed() }
  try {
    const answer = await unhurried(act({ data: asked, signal: AbortSignal.timeout(ACT_PATIENCE) }))
    hear(answer)
    if (isNew) shine(LIGHT.stored)
    tell(typeof done === 'function' ? done(answer) : done)
    return answer
  } catch (error) {
    const isRefused = (error as Error).message?.startsWith('Refused') // somebody was first, and the next answer says who
    changes++
    tell(isRefused ? refused : { text: failed, again: () => run(asked, telling) })
  } finally {
    busy = false
  }
}

export const take = ({ id }: Shown) => run({ action: 'take', input: { lambing: id } }, { failed: 'Svaret ditt er ikke lagret.' })
export const giveBack = ({ id }: Shown) => run({ action: 'give_back', input: { lambing: id } }, { failed: 'Svaret ditt er ikke tatt tilbake.' })

/** Takes back what came with a key, and offers it again. `step`: only this one of several that did. */
function takeBack(key: string, name: string, { fact, step, word = 'tatt tilbake' }: { fact?: string; step?: number; word?: string } = {}) {
  const putBack = () => run({ action: 'put_back', input: { key, step } }, { failed: `${name} er ikke satt tilbake.` })
  return run({ action: 'take_back', input: { key, step } }, { failed: `${name} er ikke ${word}.`, done: { text: `${name} er ${word}`, fact, undo: putBack } })
}
/** «Stemmer ikke»: the camera was wrong about the last lamb. */
export const notSo = ({ seen, lambs }: Shown) => takeBack(seen!, `Lam ${lambs}`, { fact: 'Det samme lammet kommer ikke igjen' })

/** Logs something new that happens now, with «Angre» for it alone. `text`: what the strip says, such as «Ferdig 04:45». */
function log(action: 'start' | 'water_bag' | 'lamb' | 'finish', input: { lambing?: number; name?: string }, at: number, text: string) {
  const key = crypto.randomUUID(), name = `${text} ${timeOf(at)}`
  const asked = { action, input: { ...input, key, at: Math.round(at) } } as Act
  return run(asked, { failed: `${name} er ikke lagret.`, done: { text: name, undo: () => run({ action: 'take_back', input: { key } }, { failed: `${name} er ikke angret.` }) }, isNew: true })
}
/** A lamb a person logs on this lambing now. It is a mark too. */
export const lambBorn = ({ id, lambs }: Shown, at: number) => log('lamb', { lambing: id }, at, `Lam ${lambs + 1} født`)
export const waterBag = ({ id }: Shown, at: number) => log('water_bag', { lambing: id }, at, 'Vannblære')
export const finish = ({ id }: { id: number }, at: number) => log('finish', { lambing: id }, at, 'Ferdig')
/** «Fødsel i gang». Without a name it is called by when it began. */
export const start = (name: string, at: number) => log('start', { name: name || undefined }, at, 'Startet')

/** What the farmer wrote or said (ADR 0015), by the same actions as the buttons. `log` has its time. */
export async function logSaid({ action, at, name, lambs }: Log & { at: number }) {
  while (busy) await new Promise((done) => setTimeout(done, 100)) // what was tapped just before
  const key = crypto.randomUUID(), what = `${{ start: 'Pressveer', water_bag: 'Vannblære', lamb: lambs > 1 ? `${lambs} lam født` : 'Lam født' }[action]} ${timeOf(at)}`
  const back = (text: string) => () => run({ action: 'take_back', input: { key } }, { failed: `${text} er ikke angret.` })
  return run({ action, input: { key, at, name, ...(action === 'lamb' && { lambs }) } } as Act, {
    isNew: true, saving: what, failed: `${what} er ikke lagret.`,
    done: ({ told }) => (told ? { ...told, undo: back(told.text) } : { text: `${what} er logget fra før` }),
    refused: { text: `${what} er ikke logget`, fact: 'Se på lamminga under «Fødsler»', isNot: true },
  })
}
/** The sheet was closed before the answer came, and nothing was logged. */
export const notLogged = (again: () => void) => tell({ text: 'Det du skrev, er ikke logget.', again: () => { tell(undefined); again() } })

/** What a person says of a silent note (`null` takes the answer back). False when it is not stored. */
export async function answerNote(key: string, isRight: boolean | null) {
  try {
    hear(await unhurried(sayOfNote({ data: { key, isRight }, signal: AbortSignal.timeout(ACT_PATIENCE) })))
    if (isRight) shine(LIGHT.stored) // a lamb is logged
    lambingsChanged()
    return true
  } catch {
    return false
  }
}

/** Gives a step another time. «Angre» gives it the one it had, also when that lay between two pictures. */
export function setTime({ steps }: Born, i: number, at: number) {
  const { id: step, at: was, from } = steps[i], name = stepName(steps, i)
  const back = () => run({ action: 'set_time', input: { step, at: was, from, isBack: true } }, { failed: `${name} er ikke flyttet tilbake.` })
  return run({ action: 'set_time', input: { step, at } }, { failed: `${name} er ikke flyttet til ${timeOf(at)}.`, done: { text: `${name} er flyttet til ${timeOf(at)}`, undo: back }, isNew: true })
}
/** «Fjern steget». */
export const removeStep = ({ steps }: Born, i: number) => takeBack(steps[i].key!, stepName(steps, i), { step: steps[i].id, word: 'fjernet' })
export function rename({ id, name: was, isNamed }: Born, name: string) {
  const call = (name?: string): Act => ({ action: 'name', input: { lambing: id, name } })
  return run(call(name), { failed: `Navnet ${name} er ikke lagret.`, done: { text: `Heter nå ${name}`, undo: () => run(call(isNamed ? was : undefined), { failed: 'Navnet er ikke byttet tilbake.' }) }, isNew: true })
}

/** The clock of a lambing, or nothing when none runs. */
export function clockOf({ steps }: Pick<Shown, 'steps'>, now: number) {
  const last = steps.at(-1)
  if (!last || last.late) return
  return reading(steps.flatMap(({ kind, at, from }) => (kind === 'finished' ? [] : [{ kind, at, from }])), now)
}

/** For a lambing's own page: asks the receiver for as long as it is open, and never the database. `isSilent`: nothing has been heard since it was opened. `picture`: the newest one, at most a minute behind. */
export function useUnderWay() {
  const [{ isHeard, isSilent }, setHeard] = useState({ isHeard: false, isSilent: false })
  const [picture, setPicture] = useState<Picture>()
  const [now, setNow] = useState(Date.now)
  const ahead = useRef(0) // the receiver's clock minus the phone's
  useEffect(() => {
    let isOver = false
    async function ask() {
      if (document.hidden) return
      const told = await newest({ signal: AbortSignal.timeout(PATIENCE) }).catch(() => undefined)
      if (isOver) return
      if (told) {
        ahead.current = told.now - Date.now()
        hear(told.underWay)
        const { picture } = told
        // Each is a download, and here it is the clock that matters.
        if (picture) setPicture((shown) => (shown && picture.receivedAt - shown.receivedAt < MINUTE ? shown : picture))
      }
      setHeard((before) => ({ isHeard: before.isHeard || !!told, isSilent: !told && !before.isHeard }))
    }
    ask()
    const asks = setInterval(ask, ASK_EVERY), ticks = setInterval(() => setNow(Date.now()), 1_000)
    document.addEventListener('visibilitychange', ask)
    return () => {
      isOver = true
      clearInterval(asks)
      clearInterval(ticks)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [])
  return { lambings: useLambings(), isReady: useSyncExternalStore(listen, () => isReady, () => true), isHeard, isSilent, picture, now: now + ahead.current }
}
