import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { accessOf, answerKnock, invite, knockFromHome, listPeople, openKnock, removePerson, takeBackPerson, type Answer, type Device, type Knock, type Seen } from './access.server'

export type { Asking, Device, Person } from './access.server'

const isId = (id: unknown): id is number => Number.isInteger(id) && (id as number) >= 1 && (id as number) < 2 ** 31
const toPerson = (id: number) => {
  if (!isId(id)) throw new Error('Not a person')
  return id
}
const toKnock = (id: string) => {
  if (typeof id !== 'string' || !/^[\w-]{22}$/.test(id)) throw new Error('Not a device')
  return id
}

/** Everybody who is in, oneself first, and who was removed in the last day. */
export const people = createServerFn().handler(({ context }) => listPeople(accessOf(context.who)))

/** «Fjern». The answer is how it stands: `leaving` when the receiver doesn't know it yet. Safe to send twice. */
export const remove = createServerFn({ method: 'POST' }).validator(toPerson).handler(({ data, context }) => removePerson(accessOf(context.who), data))
export const takeBack = createServerFn({ method: 'POST' }).validator(toPerson).handler(({ data, context }) => takeBackPerson(accessOf(context.who), data))

/** A link that lets one person in, once, for 24 hours. Each call makes a new one. */
export const newInvitation = createServerFn({ method: 'POST' }).handler(({ context }) => {
  setResponseHeader('cache-control', 'no-store')
  return invite(accessOf(context.who))
})

/** The device behind the code this phone has read, or null when it no longer waits. */
export const asking = createServerFn({ method: 'POST' }).validator(toKnock).handler(({ data, context }) => {
  accessOf(context.who)
  return openKnock(data)
})
export const answer = createServerFn({ method: 'POST' })
  .validator(({ id, yes }: { id: string; yes: boolean }) => ({ id: toKnock(id), yes: yes === true }))
  .handler(({ data, context }) => answerKnock(accessOf(context.who), data.id, data.yes))
/** The id of this phone's own Home Screen app, when it waits for a yes. */
export const askingFromHome = createServerFn({ method: 'POST' }).handler(({ context }) => {
  accessOf(context.who)
  return knockFromHome()
})

/* The invitation page is open to anybody, and server functions are not, so it asks at its own addresses. */
async function ask<T>(path: string, body: object = {}): Promise<T> {
  const said = await fetch(`/inn/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) })
  if (!said.ok) throw new Error('No answer')
  return said.json()
}
/** `key`: this phone's own for the tap to come. */
export const whatISee = (invitation: string | undefined, key: string) => ask<Seen>('hvem', { invitation, key })
export const joinAs = (name: string, invitation: string | undefined, key: string) => ask<{ state: 'in' | 'used' }>('bli-med', { name, invitation, key })
export const waitForYes = (kind: Device) => ask<Knock>('bank', { kind })
export const isAnswered = () => ask<Answer>('svar')

/** On the Home Screen of an iPhone, which has a login of its own. Others share it with the browser. */
export const isHomeScreen = () => (navigator as { standalone?: boolean }).standalone === true
/** In Safari on an iPhone. No other browser knows the word. */
export const isSafariOnPhone = () => (navigator as { standalone?: boolean }).standalone === false
export const isComputer = () => !/iPhone|iPad|Android|Mobile/.test(navigator.userAgent) && !(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // an iPad says that it is a Mac
export const thisDevice = () => (isComputer() ? 'denne PC-en' : 'denne telefonen')
