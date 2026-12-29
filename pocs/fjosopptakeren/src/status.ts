import type { Newest } from './api'
import { alertLimit, clockTime, MINUTE } from './times'
import type { useNewest } from './useNewest'

/** What a page may say about the barn now. */
export type Status =
  | { state: 'fetching' }
  /** The camera has never sent anything. */
  | { state: 'empty' }
  /** Lammevakt gives no answer. `last`: when it last did. */
  | { state: 'silent'; last?: string }
  | { state: 'seeing'; age: number }
  /** No pictures come. `past`: for longer than the limit, which is in minutes. */
  | { state: 'gone'; age: number; since: string; past: boolean; limit: number }

type Seen = ReturnType<typeof useNewest>

/** From a minute without a picture no page says that the camera sends. */
const isSending = (age: number) => age < MINUTE

/** From a minute without a picture the page says so, and from 10, or what the receiver's settings say, the limit is passed. */
export function statusOf({ picture, age, state, silentFor, said, now }: Seen): Status {
  if (state === 'silent') return { state, last: said ? clockTime(now() - silentFor, silentFor) : undefined }
  if (state === 'waiting') return { state: 'empty' }
  if (state === 'fetching' || !picture) return { state: 'fetching' }
  const limit = alertLimit(said)
  return isSending(age) ? { state: 'seeing', age } : { state: 'gone', age, since: clockTime(picture.receivedAt, age), past: age >= limit, limit: limit / MINUTE }
}

/** The newest picture as it is shown: `old` is its time when it no longer shows the barn as it is now. */
export function shownOf({ picture, age, state }: Pick<Seen, 'picture' | 'age' | 'state'>) {
  if (!picture) return
  const at = clockTime(picture.receivedAt, age), isOld = !isSending(age) || state === 'silent'
  return { src: picture.src, copy: picture.copy, ratio: picture.ratio, alt: `${isOld ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`, old: isOld ? at : undefined }
}

/** The camera in one line, from an answer of just now. */
export function cameraNow(said: Newest | 'asking' | 'silent') {
  if (said === 'asking') return '\u00a0'
  if (said === 'silent') return 'Får ikke kontakt med Lammevakt'
  if (!said.picture) return 'Ikke koblet til'
  const age = said.now - said.picture.receivedAt
  return isSending(age) ? 'Sender' : `Ingen bilder siden ${clockTime(said.picture.receivedAt, age)}`
}
