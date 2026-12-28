import { createRouter } from '@tanstack/react-router'
import { moves } from './moves'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createRouter({
    routeTree, defaultNotFoundComponent: NotFound, scrollRestoration: true,
    defaultPreload: 'render', // the page behind a link is there before the tap, so it opens and says what is wrong also without a line
    defaultViewTransition: moves,
    pathParamsAllowedCharacters: [':'], // the address of ten minutes reads as a time
  })
  // Following a link starts the new page at its title, for a screen reader too,
  // unless the page has put the focus somewhere itself: back in Natta it is on the picture that was opened.
  router.subscribe('onRendered', ({ fromLocation, pathChanged }) => {
    if (fromLocation && pathChanged && document.activeElement === document.body) document.querySelector('h1')?.focus({ preventScroll: true })
  })
  return router
}

function NotFound() {
  return (
    <main>
      <header className="lv-top">
        <h1 className="lv-h1">Siden finnes ikke</h1>
      </header>
    </main>
  )
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
