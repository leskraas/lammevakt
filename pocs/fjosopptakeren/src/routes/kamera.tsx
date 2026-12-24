import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef } from 'react'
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
      <Live onGone={() => title.current?.focus()} />
      <Link to="/kamera/pc" className="lv-btn lv-bare lv-way">Bruk en PC{chevronRight}</Link>
    </main>
  )
}
