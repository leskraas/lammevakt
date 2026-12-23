import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export const getRouter = () => createRouter({
  routeTree,
  defaultNotFoundComponent: NotFound,
  scrollRestoration: true, // back in Natta the list is where it was; not left to each browser
  pathParamsAllowedCharacters: [':'], // the address of ten minutes reads as a time
})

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
