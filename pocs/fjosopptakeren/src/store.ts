import { useSyncExternalStore } from 'react'

/** One value that outlives the pages. Those that `use` it are drawn again when it is set. The server only ever has the first one. */
export function makeStore<T>(first: T) {
  let now = first
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  return {
    get: () => now,
    set(next: T) {
      now = next
      for (const listener of listeners) listener()
    },
    use: () => useSyncExternalStore(subscribe, () => now, () => first),
  }
}
