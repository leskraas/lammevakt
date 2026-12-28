import { clockTime, LIMIT, MINUTE } from './times'
import type { useNewest } from './useNewest'

/** What a page may say about the barn now. */
export type Status =
  | { state: 'fetching' }
  /** The camera has never sent anything. */
  | { state: 'empty' }
  /** Lammevakt gives no answer. `last`: when it last did. */
  | { state: 'silent'; last?: string }
  | { state: 'seeing'; age: number }
  /** No pictures come. `past`: for longer than the limit. */
  | { state: 'gone'; age: number; since: string; past: boolean }

type Seen = ReturnType<typeof useNewest>

/** From a minute without a picture the page says so, and from 10 the limit is passed. */
export function statusOf({ picture, age, state, silentFor, said, now }: Seen): Status {
  if (state === 'silent') return { state, last: said ? clockTime(now() - silentFor, silentFor) : undefined }
  if (state === 'waiting') return { state: 'empty' }
  if (state === 'fetching' || !picture) return { state: 'fetching' }
  return age < MINUTE ? { state: 'seeing', age } : { state: 'gone', age, since: clockTime(picture.receivedAt, age), past: age >= LIMIT }
}

/** The newest picture as it is shown: `old` is its time when it no longer shows the barn as it is now. */
export function shownOf({ picture, age, state }: Pick<Seen, 'picture' | 'age' | 'state'>) {
  if (!picture) return
  const at = clockTime(picture.receivedAt, age), isOld = age >= MINUTE || state === 'silent'
  return { src: picture.src, copy: picture.copy, ratio: picture.ratio, alt: `${isOld ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`, old: isOld ? at : undefined }
}
