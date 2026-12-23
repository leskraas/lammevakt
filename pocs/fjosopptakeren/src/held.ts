/**
 * The pictures asked for while Natta or its ten minutes is open. The phone stores none (`no-store`), so the browser
 * lets go of one some time after it has left the page, and the farmer would download it again on the way back.
 * Held here, it is shown again without a download. Tried in Chromium and in
 * Playwright's WebKit, not on an iPhone.
 */
const held = new Map<string, HTMLImageElement>()

/**
 * For the `ref` of an `<img>`: a picture stays in the browser for as long as an element with it is held, also one still on its way.
 * An element of its own, since one from the page keeps the whole list it stood in.
 */
export function hold(image: HTMLImageElement | null) {
  if (!image) return
  const own = new Image()
  own.src = image.src
  held.set(own.src, own)
}

/** Natta is left, so the browser may let go of them. */
export const letGo = () => held.clear()
