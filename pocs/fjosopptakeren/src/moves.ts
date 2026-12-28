import type { ParsedLocation } from '@tanstack/react-router'

/** How far in each page lies. The tabs are 1, and a page not named here is 2. */
const DEPTH: Record<string, number> = { '/': 1, '/natta': 1, '/garden': 1, '/tall': 2.5, '/folk/inviter': 3, '/folk/pc': 3, '/kamera': 3, '/kamera/pc': 4 }
const depthOf = (path: string) => DEPTH[path] ?? 2

/** The phone has moved the pages itself, as when a finger draws the last one back. */
let isMoved = false
if (typeof addEventListener === 'function') addEventListener('popstate', (event) => { isMoved = event.hasUAVisualTransition }, true)

type Change = { fromLocation?: ParsedLocation; toLocation: ParsedLocation; pathChanged: boolean }

/** Which way the pages move, by where they lie: styles.css has the moves themselves. False: this change of address is no move. */
function typesOf({ fromLocation: from, toLocation: to, pathChanged }: Change): string[] | false {
  const isTaken = isMoved
  isMoved = false
  if (!from || !pathChanged || isTaken) return false
  const [was, is] = [from.pathname, to.pathname]
  const isTen = (path: string) => path.startsWith('/natta/')
  if (isTen(was) && isTen(is)) return false // the address only follows the farmer
  if (to.state.__TSR_index < from.state.__TSR_index || depthOf(is) < depthOf(was)) return ['back']
  return [depthOf(is) === 1 ? 'tab' : 'on']
}

export const moves = { types: typesOf }

let last: string | undefined
/** Notes the page on the screen. */
export const visited = (path: string) => { last = path }
/** The page that was on the screen before the one being opened. */
export const cameFrom = () => last
