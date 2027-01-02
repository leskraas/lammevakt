import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { keepShown, STAND_IN } from './alerts'
import { savePhone } from './api'
import { barn } from './icon'
import { timeOf } from './times'

type Alert = { title: string; body: string; tag: string; open: string; id: string; at: number }
const { kept: KEPT, off: OFF } = STAND_IN, SEEN = 'stedfortreder-sett'

/**
 * Only in `pnpm demo`. A phone of its own, whose push service is a stand-in on this machine: the app alerts it as any other phone, and
 * what comes is shown on the page. Where this browser has alerts on, it shows the same alert itself too.
 */
export function StandIn({ service }: { service: string }) {
  const router = useRouter()
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [rings, setRings] = useState<string | null>(null) // what the emergency alert says, while it rings

  useEffect(() => {
    let isOver = false
    async function ask() {
      if (location.pathname === '/inn') return // nobody is in yet
      const { title } = (await (await fetch(`${service}/pushover`)).json()) as { title: string | null }
      if (!isOver) setRings(title)
      const kept = localStorage.getItem(KEPT)
      if (kept === OFF) return
      let phone = JSON.parse(kept ?? 'null')
      if (!phone?.endpoint.startsWith(service)) { // the demo was started again, on another port
        phone = await (await fetch(`${service}/phone`, { method: 'POST' })).json()
        const { stored } = await savePhone({ data: phone })
        if (!stored) return
        localStorage.setItem(KEPT, JSON.stringify(phone))
        document.dispatchEvent(new Event('visibilitychange')) // the page reads anew whether alerts are on
        setAlerts([])
      }
      const got: Alert[] = await (await fetch(phone.endpoint)).json()
      const seen: string[] = JSON.parse(localStorage.getItem(SEEN) ?? '[]') // kept, or each alert would come again when the page is loaded
      const fresh = got.filter(({ id }) => !seen.includes(id))
      if (isOver || !fresh.length) return
      localStorage.setItem(SEEN, JSON.stringify(got.map(({ id }) => id)))
      for (const { tag, id, at } of fresh) await keepShown(tag, { id, at, shownAt: Date.now() })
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
  return (
    <div className="st-alerts" role="alert">
      {alerts.map((alert) => (
        <button key={alert.id} className="lv-alert" type="button" onClick={() => open(alert)}>
          {barn}<span><i>Varsel, stedfortreder</i><b>{alert.title}</b>{alert.body}</span><small>{timeOf(alert.at)}</small>
        </button>
      ))}
      <p>{rings ? <>Nødvarsel, stedfortreder: ringer hvert minutt med «{rings}». <button type="button" onClick={() => fetch(`${service}/pushover`, { method: 'POST' })}>Bekreft</button></> : 'Nødvarsel, stedfortreder: ringer ikke.'} <button type="button" onClick={() => setAlerts([])}>Skjul</button></p>
    </div>
  )
}
