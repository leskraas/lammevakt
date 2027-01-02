import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { savePhone } from './api'
import { barn } from './icon'
import { timeOf } from './times'

type Alert = { title: string; body: string; tag: string; open: string; id: string; at: number }
const KEPT = 'stedfortreder', SEEN = 'stedfortreder-sett'

/**
 * Only in `pnpm demo`. A phone of its own, whose push service is a stand-in on this machine: the app alerts it as any other phone, and
 * what comes is shown on the page. Where this browser has alerts on, it shows the same alert itself too.
 */
export function StandIn({ service }: { service: string }) {
  const router = useRouter()
  const [alerts, setAlerts] = useState<Alert[]>([])

  useEffect(() => {
    let isOver = false
    async function ask() {
      if (location.pathname === '/inn') return // nobody is in yet
      let phone = JSON.parse(localStorage.getItem(KEPT) ?? 'null')
      if (!phone?.endpoint.startsWith(service)) { // the demo was started again, on another port
        phone = await (await fetch(`${service}/phone`, { method: 'POST' })).json()
        const { stored } = await savePhone({ data: phone })
        if (!stored) return
        localStorage.setItem(KEPT, JSON.stringify(phone))
        setAlerts([])
      }
      const got: Alert[] = await (await fetch(phone.endpoint)).json()
      const seen: string[] = JSON.parse(localStorage.getItem(SEEN) ?? '[]') // kept, or each alert would come again when the page is loaded
      const fresh = got.filter(({ id }) => !seen.includes(id))
      if (isOver || !fresh.length) return
      localStorage.setItem(SEEN, JSON.stringify(got.map(({ id }) => id)))
      setAlerts((now) => [...fresh.reverse(), ...now])
      const worker = Notification?.permission === 'granted' ? await navigator.serviceWorker?.getRegistration() : undefined
      for (const { title, body, tag, open } of fresh) worker?.showNotification(title, { body, tag, lang: 'nb', data: open })
    }
    const timer = setInterval(() => ask().catch(() => {}), 1_000)
    return () => { isOver = true; clearInterval(timer) }
  }, [])

  function open({ open: to }: Alert) {
    setAlerts([])
    router.navigate({ to })
  }
  if (!alerts.length) return null
  const isAnswered = !alerts[0].title.includes('lam i fjøset')
  return (
    <div className="st-alerts" role="alert">
      {alerts.map((alert) => (
        <button key={alert.id} className="lv-alert" type="button" onClick={() => open(alert)}>
          {barn}<span><i>Varsel, stedfortreder</i><b>{alert.title}</b>{alert.body}</span><small>{timeOf(alert.at)}</small>
        </button>
      ))}
      <p>{isAnswered ? 'Nødvarsel, stedfortreder: ville ha stoppet nå.' : 'Nødvarsel, stedfortreder: ville ha ringt hvert minutt til noen tar den.'}</p>
    </div>
  )
}
