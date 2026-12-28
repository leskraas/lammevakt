import { makeStore } from './store'

/** How long the light round the screen is on, in milliseconds. Never over 5 seconds. */
export const LIGHT = { lamb: 4_600, alertsOn: 3_000, stored: 2_400 }

/** Northern light along the edge of the screen. It fades in and out by itself, takes no taps and says nothing the words don't. */
export const EdgeLight = ({ ms }: { ms: number }) => (
  <div className="lv-edge" style={{ animationDuration: `${ms}ms` }} aria-hidden="true"><i><b /></i><i><b /></i><i><b /></i></div>
)

const lit = makeStore<number | null>(null)

/** Lights the edge of the app's own screen. While it is lit nothing starts it again. */
export function glow(ms: number) {
  if (lit.get() !== null) return
  lit.set(ms)
  setTimeout(() => lit.set(null), ms)
}

/** Where the light of `glow` is. */
export function Glow() {
  const ms = lit.use()
  return ms === null ? null : <EdgeLight ms={ms} />
}
