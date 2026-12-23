import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { head } from '../head'

export const Route = createRootRoute({
  head: () => head,
  component: () => (
    <html lang="nb">
      <head><HeadContent /></head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
})
