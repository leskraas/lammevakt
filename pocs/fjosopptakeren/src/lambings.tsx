import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { act, newest, type Act, type UnderWay } from './api'
import { reading } from './clock'
import { LIGHT, shine } from './EdgeLight'
import type { Shown } from './lambing'
import { Slip } from './parts'
import { unhurried } from './Retry'
import { PATIENCE } from './times'

/** How long an action may take before it counts as not stored. */
const ACT_PATIENCE = 12_000
/** How long what was done is told, with «Angre». */
const TOLD_FOR = 9_000
const ASK_EVERY = 5_000

/** What the strip tells of the last thing done to a lambing. */
type Said = { text: string; fact?: string; undo?: () => void; again?: () => void; busy?: boolean }

// It outlives the pages, so «Angre» follows from the lambing to «Fjøset».
let underWay: UnderWay | undefined
/** Every lamb of the camera's this phone has heard of, so that «Angre» is no new one. */
const known = new Set<string>()
let said: Said | undefined
let hides: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()
const changed = () => { for (const listener of listeners) listener() }
const listen = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

/** Takes what was heard, unless something newer is known: the receiver can be a moment behind the app. */
function hear(heard: UnderWay) {
  if (underWay && heard.number <= underWay.number) return
  const fresh = heard.lambings.flatMap(({ seen }) => (seen && !known.has(seen) ? [seen] : []))
  if (underWay && fresh.length) shine(LIGHT.lamb) // never for one that was there when the page was opened
  for (const key of fresh) known.add(key)
  underWay = heard
  changed()
}

function tell(what: Said | undefined) {
  clearTimeout(hides)
  said = what
  if (what && !what.again) hides = setTimeout(tell, TOLD_FOR, undefined)
  changed()
}

const NONE: Shown[] = []
/** The lambings under way, the last one logged on first. `heard`: what the receiver said just now. */
export function useLambings(heard?: UnderWay) {
  useEffect(() => { if (heard) hear(heard) }, [heard])
  return useSyncExternalStore(listen, () => underWay?.lambings ?? NONE, () => NONE)
}

/** The strip about what was last done to a lambing, or nothing. */
export function useLambingSlip() {
  const now = useSyncExternalStore(listen, () => said, () => undefined)
  return now && <Slip text={now.text} fact={now.fact} busy={now.busy} onUndo={now.undo} onAgain={now.again} />
}

let busy = false
/** Runs an action, and then tells `done`, or that it is not stored, with «Prøv igjen». */
async function run(asked: Act, failed: string, done?: Said) {
  if (busy) return
  busy = true
  if (said) { said = { ...said, busy: true }; changed() }
  try {
    hear(await unhurried(act({ data: asked, signal: AbortSignal.timeout(ACT_PATIENCE) })))
    tell(done)
  } catch (error) {
    const isRefused = (error as Error).message?.startsWith('Refused') // somebody was first, and the next answer says who
    tell(isRefused ? undefined : { text: failed, again: () => run(asked, failed, done) })
  }
  busy = false
}

export const take = ({ id }: Shown) => run({ action: 'take', input: { lambing: id } }, 'Svaret ditt er ikke lagret.')
export const giveBack = ({ id }: Shown) => run({ action: 'give_back', input: { lambing: id } }, 'Svaret ditt er ikke tatt tilbake.')

/** Takes back what came with a key, and offers it again. */
function takeBack(key: string, name: string, fact?: string) {
  const putBack = () => run({ action: 'put_back', input: { key } }, `${name} er ikke satt tilbake.`)
  return run({ action: 'take_back', input: { key } }, `${name} er ikke tatt tilbake.`, { text: `${name} er tatt tilbake`, fact, undo: putBack })
}
/** «Stemmer ikke»: the camera was wrong about the last lamb. */
export const notSo = ({ seen, lambs }: Shown) => takeBack(seen!, `Lam ${lambs}`, 'Det samme lammet kommer ikke igjen')

/** A lamb a person logs on this lambing now. */
export function lambBorn({ id, lambs }: Shown, at: number) {
  const key = crypto.randomUUID(), name = `Lam ${lambs + 1}`
  return run({ action: 'lamb', input: { key, at: Math.round(at), lambing: id } }, `${name} er ikke lagret.`, { text: `${name} er lagret`, undo: () => takeBack(key, name) })
}

/** The clock of a lambing, or nothing when none runs. */
export function clockOf({ steps }: Shown, now: number) {
  const last = steps.at(-1)
  if (!last || last.late) return
  return reading(steps.flatMap(({ kind, at, from }) => (kind === 'finished' ? [] : [{ kind, at, from }])), now)
}

/** For a lambing's own page: asks the receiver for as long as it is open, and never the database. `isSilent`: nothing has been heard since it was opened. */
export function useUnderWay() {
  const [{ isHeard, isSilent }, setHeard] = useState({ isHeard: false, isSilent: false })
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
  return { lambings: useLambings(), isHeard, isSilent, now: now + ahead.current }
}
