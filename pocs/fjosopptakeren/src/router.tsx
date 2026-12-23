import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export const getRouter = () => createRouter({ routeTree, defaultNotFoundComponent: NotFound })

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
