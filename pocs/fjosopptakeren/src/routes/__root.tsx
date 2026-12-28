import { createRootRoute, HeadContent, Outlet, Scripts, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { watchForHomeScreen } from '../access'
import { head } from '../head'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

function Root() {
  const navigate = useNavigate()
  useEffect(() => watchForHomeScreen(() => navigate({ to: '/slipp-inn' })), [])
  // The code page leaves the note when it opens this page: «Åpne» is gone, so the heading takes the focus,
  // unless the farmer has moved it while the scripts were on their way.
  useEffect(() => {
    try {
      if (!sessionStorage.getItem('opened')) return
      sessionStorage.removeItem('opened')
    } catch {
      return // a browser that stores nothing
    }
    if (document.activeElement !== document.body) return
    const title = document.querySelector('h1')
    title?.setAttribute('tabindex', '-1')
    title?.focus()
  }, [])
  return (
    <html lang="nb">
      <head><HeadContent /></head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}
