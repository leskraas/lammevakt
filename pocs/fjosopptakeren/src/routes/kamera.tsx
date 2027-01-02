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
        {isNew && <Link to="/" className="lv-btn lv-main">Ferdig</Link>}
        <Search isLight={!isNew} isHelpOn={!!isHelpOn} way={open} />
        <Link to="/kamera/pc" className="lv-btn lv-bare">Bruk en PC</Link>
      </>
    )} />
  )
}

/** The way to the page that finds the camera. The phone must leave the app for it: a page on HTTPS may not call the camera (ADR 0007). Not light beside «Ferdig»: one light button per screen. `isHelpOn`: that page has «Spør» too, which it can't know by itself. `way`: for «Spør» here, which opens it too. */
function Search({ isLight, isHelpOn, way }: { isLight: boolean; isHelpOn: boolean; way: RefObject<(() => void) | undefined> }) {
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
      {state === 'failed' && <p className="lv-slip lv-failed" role="alert">Får ikke åpnet siden som leter.</p>}
      <button className={isLight ? 'lv-btn lv-main' : 'lv-btn'} type="button" aria-disabled={state === 'busy'} onClick={open}>{state === 'busy' ? 'Åpner' : 'Let etter kameraet'}</button>
    </>
  )
}
