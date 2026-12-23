import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createRouter({ routeTree, defaultNotFoundComponent: NotFound, scrollRestoration: true })
  // Following a link starts the new page at its title, for a screen reader too.
  router.subscribe('onRendered', ({ fromLocation, pathChanged }) => {
    if (fromLocation && pathChanged) document.querySelector('h1')?.focus({ preventScroll: true })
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
