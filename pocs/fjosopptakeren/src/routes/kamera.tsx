import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { helperPage } from '../api'
import { chevronLeft, chevronRight } from '../icon'
import { Live } from '../Live'

export const Route = createFileRoute('/kamera')({ component: Page, head: () => ({ meta: [{ title: 'Koble til kamera' }] }) })

function Page() {
  const title = useRef<HTMLHeadingElement>(null)
  return (
    <main className="connect">
      <header className="lv-top">
        <Link to="/" className="lv-btn lv-bare lv-back">{chevronLeft}Fjøset</Link>
      </header>
      <h1 className="lv-h1 setup-title" ref={title} tabIndex={-1}>Koble til kamera</h1>
      <Live onGone={() => title.current?.focus()} ways={(isNew) => <Search isLight={!isNew} />} />
      <Link to="/kamera/pc" className="lv-btn lv-bare lv-way">Bruk en PC{chevronRight}</Link>
    </main>
  )
}

/** The way to the page that finds the camera. The phone must leave the app for it: a page on HTTPS may not call the camera (ADR 0007). Not light beside «Ferdig»: one light button per screen. */
function Search({ isLight }: { isLight: boolean }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready')
  async function open() {
    if (state === 'busy') return
    setState('busy')
    try {
      location.assign(await helperPage())
      setState('ready') // for the way back
    } catch {
      setState('failed')
    }
  }
  return (
    <div className="ways">
      {state === 'failed' && <p className="lv-unsaved" role="alert">Får ikke åpnet siden som leter.</p>}
      <button className={isLight ? 'lv-btn lv-main' : 'lv-btn'} type="button" aria-disabled={state === 'busy'} onClick={open}>{state === 'busy' ? 'Åpner' : 'Let etter kameraet'}</button>
    </div>
  )
}
