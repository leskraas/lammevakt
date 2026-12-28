import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { helperPage } from '../api'
import { Frame } from '../Frame'
import { useLive } from '../Live'
import { Way } from '../way'

export const Route = createFileRoute('/kamera')({ component: Page, head: () => ({ meta: [{ title: 'Koble til kamera, Lammevakt' }] }) })

function Page() {
  const { picture, isNew, shot, status, again } = useLive({ sees: true })
  return (
    <Frame
      back={{ to: '/kameraet', label: 'Kameraet' }}
      behind={picture?.src}
      foot={<>
        {again}
        {isNew && <Way className="lv-btn lv-main" to="/">Ferdig</Way>}
        <Search isLight={!isNew} />
        <Way className="lv-btn lv-bare" to="/kamera/pc">Bruk en PC</Way>
      </>}
    >
      {shot}
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Koble til kamera</h1>
        {status}
      </div>
    </Frame>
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
    <>
      {state === 'failed' && <div className="lv-slip lv-dashed" role="alert"><p>Får ikke åpnet siden som leter.</p></div>}
      <button className={isLight ? 'lv-btn lv-main' : 'lv-btn'} type="button" aria-disabled={state === 'busy'} onClick={open}>{state === 'busy' ? 'Åpner' : 'Let etter kameraet'}</button>
    </>
  )
}
