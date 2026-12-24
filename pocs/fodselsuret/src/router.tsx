import { createRouter } from '@tanstack/react-router'
import { NoContact } from './NoContact'
import { routeTree } from './routeTree.gen'

// `Lambings` alone decides where the list stands after a lambing's page: an undo there may have moved the lambing.
export const getRouter = () => createRouter({ routeTree, scrollRestoration: () => false, defaultErrorComponent: () => <NoContact /> })

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
