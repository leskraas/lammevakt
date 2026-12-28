import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { useEffect } from 'react'
import { askingFromHome, isSafariOnPhone } from '../access'
import { head } from '../head'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

function Root() {
  useAskedFromHome()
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

/** An iPhone's Home Screen app can wait for a yes from the same phone's Safari (M38). Safari asks when it is opened on Lammevakt, and each time it is taken up again; no other browser asks at all. */
function useAskedFromHome() {
  useEffect(() => {
    if (!isSafariOnPhone()) return
    const ask = async () => {
      if (document.hidden || ['/inn', '/slipp-inn'].includes(location.pathname)) return
      const id = await askingFromHome({ signal: AbortSignal.timeout(8_000) }).catch(() => null) // the page itself says when there is no contact
      if (id) location.assign(`/slipp-inn#${id}`)
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => document.removeEventListener('visibilitychange', ask)
  }, [])
}
