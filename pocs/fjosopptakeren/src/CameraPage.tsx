import { useState } from 'react'
import { helperPage } from './api'

type State = 'ready' | 'busy' | 'failed'

/** Opens the receiver's page that finds the camera, sets it up and turns it. The phone must leave the app for it: a page on HTTPS may not call the camera (ADR 0007). `isHelpOn`: that page has «Spør» too, which it can't know by itself. */
export function useCameraPage(isHelpOn: boolean) {
  const [state, setState] = useState<State>('ready')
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
  return { state, open }
}

export const CameraPageButton = ({ state, open, className, children }: { state: State; open: () => void; className: string; children: string }) => (
  <>
    {state === 'failed' && <p className="lv-slip lv-failed" role="alert">Får ikke åpnet siden for kameraet.</p>}
    <button className={className} type="button" aria-disabled={state === 'busy'} onClick={open}>{state === 'busy' ? 'Åpner' : children}</button>
  </>
)
