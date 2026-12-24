import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { areAlertsOn, mayAlert, turnOn } from '../alerts'
import { bell, bellOff, chevronLeft } from '../icon'

export const Route = createFileRoute('/varsler')({ component: Alerts, head: () => ({ meta: [{ title: 'Varsler' }] }) })

function Alerts() {
  const [on, setOn] = useState<boolean>() // not known until the phone has been read
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => void areAlertsOn().catch(() => false).then(setOn), []) // a browser without web push has none on
  // When the page opens, and when the button that had the focus has gone.
  useEffect(() => {
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true })
  }, [on])

  async function tap() {
    if (state === 'working') return
    setState('working')
    const shown = new Promise((done) => setTimeout(done, 600)) // long enough to be read
    try {
      const allowed = await mayAlert()
      if (allowed) await turnOn()
      await shown
      setOn(allowed)
      setState('idle')
    } catch {
      await shown
      setState('failed')
    }
  }

  return (
    <main>
      <header className="lv-top">
        <Link to="/" className="lv-btn lv-bare lv-back">{chevronLeft}Fjøset</Link>
      </header>
      {on !== undefined && (
        <div className="alerts">
          <div className="about">
            <h1 className="lv-h1" ref={title} tabIndex={-1}>{on ? bell : bellOff}{on ? 'Varsler er på' : 'Varsler er av'}</h1>
            <p>
              {on ? 'Denne telefonen får ett varsel når det ikke har kommet bilder på en stund, og ett når de er tilbake.'
                : 'Slå dem på, så får denne telefonen ett varsel når det ikke har kommet bilder på en stund, og ett når de er tilbake.'}
            </p>
          </div>
          {!on && <button className="lv-btn lv-main" type="button" aria-disabled={state === 'working'} onClick={tap}>{state === 'working' ? 'Slår på' : 'Slå på varsler'}</button>}
          <p className="lv-small" role="status">{state === 'failed' && 'Ikke slått på. Får ikke kontakt med Lammevakt.'}</p>
        </div>
      )}
    </main>
  )
}
