import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AppLight } from '../EdgeLight'
import { head } from '../head'
import { MarksSaid } from '../MarkButtons'
import { Ways, type WayProps } from '../way'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

const RealWay = (props: WayProps) => <Link {...props} to={props.to as '/'} /> // «Hvem er med» and «Se en natt» come with pieces of their own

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
        <Ways.Provider value={RealWay}><Outlet /></Ways.Provider>
        <MarksSaid />
        <AppLight />
        <Scripts />
      </body>
    </html>
  )
}
