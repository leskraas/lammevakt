import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { useEffect } from 'react'
import { App } from '../App'
import { head } from '../head'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

function Root() {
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
        <App><Outlet /></App>
        <Scripts />
      </body>
    </html>
  )
}
