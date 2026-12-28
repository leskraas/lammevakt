import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { linkTo, listPeople, newInvitation, removePerson, restorePerson, type Device, type Knock, type Person } from './access.server'

export type { Device, Knock, Person }

/** Only a person decides who is in: a phone with the farm's code has no name yet. */
const personOf = (who: { is: string; hash?: string } | undefined) => {
  if (who?.is !== 'person' || !who.hash) throw new Error('Not a person')
  return who.hash
}
const isId = (id: number) => {
  if (!Number.isInteger(id) || id < 1 || id >= 2 ** 31) throw new Error('Not a person')
  return id
}

/** Everybody who is in or was, in the order they came. */
export const people = createServerFn().handler(({ context }): Promise<Person[]> => listPeople(personOf(context.who)))
/** Shuts a person out everywhere, and gives the list as it then is. Safe to send twice. */
export const remove = createServerFn({ method: 'POST' }).validator(isId).handler(({ data, context }): Promise<Person[]> => removePerson(data, personOf(context.who)))
/** Takes a removal back. */
export const restore = createServerFn({ method: 'POST' }).validator(isId).handler(({ data, context }): Promise<Person[]> => restorePerson(data, personOf(context.who)))

/** A new link that lets one person in, once, within a day. */
export const invite = createServerFn({ method: 'POST' }).handler(async ({ context }) => {
  setResponseHeader('cache-control', 'no-store')
  return linkTo('/inn', await newInvitation(personOf(context.who)))
})

/** What this phone or PC is told when it opens `/inn`. `by`: whom the invitation is from, null for the owner's. */
export type Seen = { state: 'in' | 'farm' | 'removed' | 'used' | 'stranger' } | { state: 'invited'; by: string | null }
export type Waiting = (Knock & { state: 'waiting' | 'seen' }) | { state: 'in' | 'no' | 'full' }

/** The invitation page's own questions, which a stranger may ask. */
export type Questions = {
  hvem: { asks: { token?: string }; gets: Seen }
  'bli-med': { asks: { token?: string; name: string; tap: string }; gets: { state: 'in' | 'used' } }
  bank: { asks: { device: Device; again?: boolean }; gets: Waiting }
  svar: { asks: { id?: string; answer?: 'yes' | 'no' }; gets: { knock: Knock | null } | { stored: boolean } }
}

/** Asks one of them. Fails when there is no answer, or none we can use. */
export async function askDoor<What extends keyof Questions>(what: What, asks: Questions[What]['asks'], signal = AbortSignal.timeout(10_000)): Promise<Questions[What]['gets']> {
  const answer = await fetch(`/inn/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(asks), signal })
  if (!answer.ok) throw new Error('No answer')
  return answer.json()
}

/** The words change on a computer. Only in the browser. */
export const isPc = () => matchMedia('(pointer: fine)').matches
/** In an app on an iPhone's Home Screen, which has a login of its own, apart from Safari's. Only Apple's phones and tablets say either. */
const isHomeScreen = () => (typeof navigator === 'undefined' ? undefined : (navigator as { standalone?: boolean }).standalone)
export const deviceNow = (): Device => (isHomeScreen() ? 'home' : isPc() ? 'pc' : 'phone')

/**
 * In Safari on an iPhone: when the app on this phone's Home Screen waits for a yes, `onWaiting` goes to the page that asks.
 * One question when Lammevakt is opened or taken up again there, and none anywhere else.
 */
export function watchForHomeScreen(onWaiting: () => void) {
  if (isHomeScreen() !== false) return
  const ask = () => {
    if (document.hidden || ['/inn', '/slipp-inn'].includes(location.pathname)) return
    askDoor('svar', {}).then((said) => { if ('knock' in said && said.knock) onWaiting() }, () => {}) // no answer is no question
  }
  ask()
  document.addEventListener('visibilitychange', ask)
  return () => document.removeEventListener('visibilitychange', ask)
}

/** «Du, Kari, Per og 6 til»: who is in, in a few words. */
export function whoIsIn(list: Person[]) {
  const names = ['Du', ...list.filter((one) => one.state === 'in' && !one.isMe).map((one) => one.name)]
  if (names.length > 3) return `${names.slice(0, 3).join(', ')} og ${names.length - 3} til`
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} og ${names.at(-1)}` : 'Bare du'
}
