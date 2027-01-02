import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, useState, type RefObject } from 'react'
import { helperPage } from '../api'
import { Ask } from '../Ask'
import { Live } from '../Live'
import { useHelp } from '../useHelp'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/kamera')({ component: Page, head: () => ({ meta: [{ title: 'Koble til kamera, Lammevakt' }] }) })

function Page() {
  const isHelpOn = useHelp()
  const open = useRef<() => void>(undefined)
  return (
    <Live back={{ to: '/kameraet', label: 'Kameraet' }} right={<Ask place="app" deeds={{ search: () => open.current?.() }} />} head={<h1 className="lv-say" tabIndex={-1}>Koble til kamera</h1>} onGone={toTitle} looks foot={(isNew) => (
      <>
        {isNew && <Link to="/klar" className="lv-btn lv-main">Ser riktig ut</Link>}
        <Search isFraming={isNew} isHelpOn={!!isHelpOn} way={open} />
        {!isNew && <Link to="/kamera/pc" className="lv-btn lv-bare">Bruk en PC</Link>}
      </>
    )} />
  )
}

/** The way to the page that finds the camera. The phone must leave the app for it: a page on HTTPS may not call the camera (ADR 0007). `isFraming`: pictures come, so the farmer goes there to turn the camera; it is the same page, which offers that once it has found it. `isHelpOn`: that page has «Spør» too, which it can't know by itself. `way`: for «Spør» here, which opens it too. */
function Search({ isFraming, isHelpOn, way }: { isFraming: boolean; isHelpOn: boolean; way: RefObject<(() => void) | undefined> }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready')
  async function open() {
    if (state === 'busy') return
    setState('busy')
    try {
      location.assign(`${await helperPage()}${isHelpOn ? '.spor' : ''}`)
      setState('ready') // for the way back
    } catch {
      setState('failed')
    }
  }
  way.current = open
  return (
    <>
      {state === 'failed' && <p className="lv-slip lv-failed" role="alert">Får ikke åpnet siden for kameraet.</p>}
      <button className={isFraming ? 'lv-btn lv-bare' : 'lv-btn lv-main'} type="button" aria-disabled={state === 'busy'} onClick={open}>{state === 'busy' ? 'Åpner' : isFraming ? 'Still inn bildet' : 'Let etter kameraet'}</button>
    </>
  )
}
