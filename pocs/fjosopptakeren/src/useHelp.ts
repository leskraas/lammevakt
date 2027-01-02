import { useEffect, useSyncExternalStore } from 'react'
import { helpIsOn, type Helped } from './helpApi'

/** As long as the farmer waits. Then every step can be done as before. */
const PATIENCE = 15_000

const FULL = 'spurt-nok'
/** The farm's day, which the questions are counted by. */
const today = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Oslo' })

let isOn: boolean | undefined // nobody knows before the app has answered
let asking = false
const readers = new Set<() => void>()
const tell = () => { for (const read of readers) read() }

function known() {
  try {
    if (localStorage.getItem(FULL) === today()) return false
  } catch {} // a browser that stores nothing
  return isOn
}
async function ask() {
  if (isOn !== undefined || asking) return
  asking = true
  isOn = await helpIsOn({ signal: AbortSignal.timeout(PATIENCE) }).catch(() => undefined) // the next page asks again
  asking = false
  tell()
}

/** Whether «Spør» and «Vis meg skjermen» are on the page: only with the owner's key, and not when the day has had all its questions. Undefined until it is known. */
export function useHelp() {
  useEffect(() => { ask() }, [])
  return useSyncExternalStore((read) => { readers.add(read); return () => readers.delete(read) }, known, () => undefined)
}

/** One question, and what came of it. Never longer than 15 seconds, whatever happens on the way. */
export async function helped<T>(question: (options: { signal: AbortSignal }) => Promise<Helped<T>>): Promise<Helped<T>> {
  const signal = AbortSignal.timeout(PATIENCE)
  const late = new Promise<Helped<T>>((done) => signal.addEventListener('abort', () => done({ state: 'silent' })))
  const answer = await Promise.race([question({ signal }).catch((): Helped<T> => ({ state: 'silent' })), late])
  if (answer.state === 'off') isOn = false
  if (answer.state === 'full') try { localStorage.setItem(FULL, today()) } catch {}
  return answer
}
/** After an answer that shuts the help: the buttons go when the farmer has read why, and not under his finger. */
export const lookAgain = tell
