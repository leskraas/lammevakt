import { useEffect, useSyncExternalStore } from 'react'

/** How long the light round the screen is on, in milliseconds. Never over 5 seconds. */
export const LIGHT = { lamb: 4_600, alertsOn: 3_000, stored: 2_400, firstPicture: 3_000, looking: 4_600 }

/** Northern light along the edge of the screen. It fades in and out by itself, takes no taps and says nothing the words don't. */
export const EdgeLight = ({ ms }: { ms: number }) => (
  <div className="lv-edge" style={{ animationDuration: `${ms}ms` }} aria-hidden="true"><i><b /></i><i><b /></i><i><b /></i></div>
)

let lit: { ms: number } | undefined
const listeners = new Set<() => void>()
const change = (to: typeof lit) => { lit = to; for (const listener of listeners) listener() }
const listen = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

/** Lights the edge of the app for this long. While it is lit it does not start over. */
export const shine = (ms: number) => { if (!lit) change({ ms }) }

/** The app's own light, over whatever page is open. */
export function AppLight() {
  const light = useSyncExternalStore(listen, () => lit, () => undefined)
  useEffect(() => {
    if (!light) return
    const timer = setTimeout(() => change(undefined), light.ms)
    return () => clearTimeout(timer)
  }, [light])
  return light && <EdgeLight ms={light.ms} />
}
