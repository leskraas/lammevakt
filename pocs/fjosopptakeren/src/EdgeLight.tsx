/** How long the light round the screen is on, in milliseconds. Never over 5 seconds. */
export const LIGHT = { lamb: 4_600, alertsOn: 3_000, stored: 2_400 }

/** Northern light along the edge of the screen. It fades in and out by itself, takes no taps and says nothing the words don't. */
export const EdgeLight = ({ ms }: { ms: number }) => (
  <div className="lv-edge" style={{ animationDuration: `${ms}ms` }} aria-hidden="true"><i><b /></i><i><b /></i><i><b /></i></div>
)
