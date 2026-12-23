import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { useEffect } from 'react'
import { head } from '../head'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

function Root() {
  // The code page leaves the note when it opens this page: «Åpne» is gone, so the heading takes the focus.
  useEffect(() => {
    if (!sessionStorage.getItem('opened')) return
    sessionStorage.removeItem('opened')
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
