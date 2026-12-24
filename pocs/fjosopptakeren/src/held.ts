import { pictureUrl } from './api'

/**
 * The pictures asked for while Natta or its ten minutes is open. The phone stores none (`no-store`), so the browser
 * lets go of one some time after it has left the page, and the farmer would download it again on the way back.
 * Held here, it is shown again without a download. Tried in Chromium and in
 * Playwright's WebKit, not on an iPhone.
 */
const held = new Map<string, HTMLImageElement>()
/** The ids that the ten minutes have asked for, which may be given up. Those Natta asked for may not: its list shows them. */
const asked = new Set<string>()

const cantBeDrawn = (own: HTMLImageElement) => own.complete && !own.naturalWidth

/** The element that holds the picture at this address, asked for now unless it is here or on its way. */
function holdAt(src: string) {
  let own = held.get(src)
  if (!own || cantBeDrawn(own)) { // the last try failed
    own = new Image()
    own.decoding = 'sync'
    own.src = src
    held.set(src, own)
  }
  return own
}

/**
 * For the `ref` of an `<img>`: a picture stays in the browser for as long as an element with it is held, also one still on its way.
 * An element of its own, since one from the page keeps the whole list it stood in. A page that shows the held one takes it out again.
 */
export const hold = (image: HTMLImageElement | null) => void (image && holdAt(image.getAttribute('src')!))

/** Asks for the picture ahead of its turn, or joins the download on its way. Settles when it can be drawn, or can't be fetched. */
export function fetchPicture(id: string) {
  if (!held.has(pictureUrl(id)) || hasFailed(id)) asked.add(id)
  return holdAt(pictureUrl(id)).decode()
}

/** The last try failed, and there has been no other. */
export function hasFailed(id: string) {
  const own = held.get(pictureUrl(id))
  return !!own && cantBeDrawn(own)
}

/** Gives up the picture's download, also one that stands still, so the next try is a new one. */
export function giveUp(id: string) {
  held.get(pictureUrl(id))?.removeAttribute('src')
  held.delete(pictureUrl(id))
}

/** Gives up the downloads on their way for the ten minutes, so that these get the whole link. */
export function giveUpAllBut(ids: string[]) {
  for (const id of asked) {
    if (ids.includes(id)) continue
    if (!held.get(pictureUrl(id))?.complete) giveUp(id)
    asked.delete(id)
  }
}

/** The picture's element, when it can be drawn at once. */
export function drawable(id: string) {
  const own = held.get(pictureUrl(id))
  return own?.complete && own.naturalWidth ? own : undefined
}

/** Natta is left, so the browser may let go of them. */
export function letGo() {
  giveUpAllBut([])
  held.clear()
}
