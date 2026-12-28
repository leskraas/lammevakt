import { createRootRoute, HeadContent, Link, Outlet, Scripts, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { askingFromHome, isSafariOnPhone } from '../access'
import { confirmAlerts, onTapped } from '../alerts'
import { AppLight } from '../EdgeLight'
import { head } from '../head'
import { MarksSaid } from '../MarkButtons'
import { Ways, type WayProps } from '../way'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

const RealWay = (props: WayProps) => <Link {...props} to={props.to as '/'} /> // `/lamming` has no page until #202

function Root() {
  useAskedFromHome()
  useConfirmedAlerts()
  const navigate = useNavigate()
  useEffect(() => onTapped((path) => void navigate({ to: path as '/' })), [])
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

/** Once each time the app is loaded, a phone with alerts on makes sure that the app still has it. «Varsler» does so itself, and at `/inn` nobody may be in yet. */
function useConfirmedAlerts() {
  useEffect(() => {
    if (!['/inn', '/varsler'].includes(location.pathname)) confirmAlerts()
  }, [])
}
