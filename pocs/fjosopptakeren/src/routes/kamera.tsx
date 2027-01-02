import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, type RefObject } from 'react'
import { Ask } from '../Ask'
import { CameraPageButton, useCameraPage } from '../CameraPage'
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

/** The way to the page that finds the camera. `isFraming`: pictures come, so the farmer goes there to turn it. `isHelpOn`: that page has «Spør» too, which it can't know by itself. `way`: for «Spør» here, which opens it too. */
function Search({ isFraming, isHelpOn, way }: { isFraming: boolean; isHelpOn: boolean; way: RefObject<(() => void) | undefined> }) {
  const { state, open } = useCameraPage(isHelpOn)
  way.current = open
  return <CameraPageButton state={state} open={open} className={isFraming ? 'lv-btn lv-bare' : 'lv-btn lv-main'}>{isFraming ? 'Still inn bildet' : 'Let etter kameraet'}</CameraPageButton>
}
