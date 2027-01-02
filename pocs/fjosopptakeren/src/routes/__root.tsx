import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { askingFromHome, isSafariOnPhone } from '../access'
import { confirmAlerts } from '../alerts'
import { AppLight } from '../EdgeLight'
import { FootNote } from '../Frame'
import { head } from '../head'
import { LambingsSaid } from '../lambings'
import { MarksSaid } from '../MarkButtons'
import { KEPT_SHAPE } from '../shape'
import { StandIn } from '../StandIn'
import { Ways, type WayProps } from '../way'

export const Route = createRootRoute({
  head: () => head,
  component: Root,
})

/** The address of the stand-in for the push services, in `pnpm demo` alone. */
const DEMO: string | undefined = import.meta.env.VITE_STAND_IN

const RealWay = ({ to, ...rest }: WayProps) => { const [path, hash] = to.split('#'); return <Link {...rest} to={path as '/'} hash={hash} /> }

function Root() {
  useAskedFromHome()
  useConfirmedAlerts()
  useTappedAlert()
  return (
    <html lang="nb" suppressHydrationWarning>{/* its style is from KEPT_SHAPE */}
      <head><HeadContent /><script dangerouslySetInnerHTML={{ __html: KEPT_SHAPE }} /></head>
      <body>
        <Ways.Provider value={RealWay}><FootNote.Provider value={DEMO && 'Prøveversjon: tegnede bilder, ingen ekte varsler.'}><Outlet /></FootNote.Provider></Ways.Provider>
        {DEMO && <StandIn service={DEMO} />}
        <MarksSaid />
        <LambingsSaid />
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

/** A tap on an alert: `public/sw.js` asks the open page to go to what it is about. */
function useTappedAlert() {
  const router = useRouter()
  useEffect(() => {
    const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const go = ({ data, ports }: MessageEvent) => {
      if (typeof data?.open !== 'string') return
      ports[0]?.postMessage(true)
      router.navigate({ to: data.open })
    }
    container?.addEventListener('message', go)
    return () => container?.removeEventListener('message', go)
  }, [router])
}

/** Once each time the app is loaded, a phone with alerts on makes sure that the app still has it. «Varsler» does so itself, and at `/inn` nobody may be in yet. */
function useConfirmedAlerts() {
  useEffect(() => {
    if (!['/inn', '/varsler'].includes(location.pathname)) confirmAlerts()
  }, [])
}
