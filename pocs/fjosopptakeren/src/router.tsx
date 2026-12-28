import { createRouter } from '@tanstack/react-router'
import { Frame } from './Frame'
import { routeTree } from './routeTree.gen'

/** How far in a page is: the three tabs first. A page behind another comes from the right, and goes back the same way. */
function depthOf(path: string) {
  if (path === '/' || path === '/natta' || path === '/garden') return 1
  if (path.startsWith('/kamera/')) return 4
  return path === '/kamera' ? 3 : path.split('/').length
}

let drawnByPhone = false // the phone has moved the page itself, when the farmer swiped back
if (typeof window !== 'undefined') {
  addEventListener('popstate', (event) => { drawnByPhone = event.hasUAVisualTransition }, true)
  // While one page moves in over another, the browser gives a tap to neither of them. Such a tap ends the movement, and goes to what is under the finger.
  addEventListener('click', ({ target, clientX, clientY }) => {
    const moving = document.activeViewTransition
    if (!moving || target !== document.documentElement) return
    moving.skipTransition()
    moving.finished.then(() => document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('a, button')?.click())
  })
}

export function getRouter() {
  const router = createRouter({
    routeTree, defaultNotFoundComponent: NotFound, scrollRestoration: true,
    scrollToTopSelectors: ['.lv-main-part', '.lv-page'], // what scrolls inside a page
    defaultViewTransition: { types: ({ fromLocation, toLocation, pathChanged }) => {
      const isMoved = drawnByPhone
      drawnByPhone = false
      if (!fromLocation || !pathChanged || isMoved) return false
      const by = depthOf(toLocation.pathname) - depthOf(fromLocation.pathname)
      if (!by && depthOf(toLocation.pathname) > 1) return false // on into the next ten minutes
      return [by > 0 ? 'on' : by < 0 ? 'back' : 'tab']
    } },
    defaultPreload: 'render', // the page behind a link is there before the tap, so it opens and says what is wrong also without a line
    pathParamsAllowedCharacters: [':'], // the address of ten minutes reads as a time
  })
  // Following a link starts the new page at its title, for a screen reader too,
  // unless the page has put the focus somewhere itself: back in Natta it is on the picture that was opened.
  router.subscribe('onRendered', ({ fromLocation, pathChanged }) => {
    if (fromLocation && pathChanged && document.activeElement === document.body) document.querySelector('h1')?.focus({ preventScroll: true })
  })
  return router
}

const NotFound = () => (
  <Frame title="Lammevakt" tab="/">
    <div className="lv-body"><h2 className="lv-say">Siden finnes ikke.</h2></div>
  </Frame>
)

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
