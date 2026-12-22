import { createRouter } from '@tanstack/react-router'
import { NoContact } from './NoContact'
import { routeTree } from './routeTree.gen'

export const getRouter = () => createRouter({ routeTree, defaultErrorComponent: () => <NoContact /> })

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
