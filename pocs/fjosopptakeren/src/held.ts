/**
 * The pictures asked for while Natta or its ten minutes is open. The phone stores none (`no-store`), so the browser
 * lets go of one some time after it has left the page, and the farmer would download it again on the way back.
 * Held here, it is shown again without a download. Tried in Chromium only.
 */
const held = new Map<string, HTMLImageElement>()

/** For the `ref` of an `<img>`: a picture stays in the browser for as long as an element with it is held, also one still on its way. */
export function hold(image: HTMLImageElement | null) {
  if (image) held.set(image.src, image)
}

/** Natta is left, so the browser may let go of them. */
export const letGo = () => held.clear()
