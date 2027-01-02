import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { AskSheet } from '../Ask'
import { Frame } from '../Frame'
import { isPlace, shownFrom, type PlaceId } from '../help'
import { backToCamera, type Errand } from '../otherTab'
import { useHelp } from '../useHelp'

/**
 * «Spør» from the camera's page on the receiver, in a tab of its own. That page is open to anybody and without encryption, so the farmer writes here
 * instead, and only the name of the step comes with him, after the `#`.
 */
export const Route = createFileRoute('/spor')({
  ssr: false, // the step is in the browser alone
  head: () => ({ meta: [{ title: 'Spør, Lammevakt' }] }),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const isOn = useHelp()
  const [place] = useState<PlaceId>(() => { const name = location.hash.slice(1); return isPlace(name) ? name : 'start' })
  const [isOpen, setIsOpen] = useState(true)
  const [isLeaving, setIsLeaving] = useState(false)
  const back = (errand?: Errand) => { setIsLeaving(true); backToCamera(errand, () => setIsLeaving(false)) }
  useEffect(() => { if (isOn === false) setIsOpen(false) }, [isOn])

  return (
    <Frame className="he-page" foot={!isLeaving && !isOpen && <>
      <button className="lv-btn lv-main" type="button" onClick={() => back()}>Tilbake til kameraet</button>
      {isOn && <button className="lv-btn lv-bare" type="button" onClick={() => setIsOpen(true)}>Spør igjen</button>}
    </>}>
      <div className="lv-body">
        <h1 className={isOpen || isLeaving ? 'heard' : 'lv-say'} tabIndex={-1}>{isOpen ? 'Spør' : 'Kameraet står i den andre fanen.'}</h1>
        {!isOpen && !isLeaving && <p className="lv-muted">Lukker ikke denne seg selv, bytter du fane øverst eller nederst i nettleseren.</p>}
      </div>
      {isOpen && isOn && (
        <AskSheet place={place} onClosed={() => { setIsOpen(false); setIsLeaving((is) => { if (!is) back(); return true }) }} deeds={{
          search: () => back('search'), address: () => back('address'), fixed: () => back('fixed'),
          // In place of this page, so that the tab still closes by itself.
          screen: () => navigate({ to: '/skjermen', hash: shownFrom(place), replace: true }),
          pc: () => navigate({ to: '/kamera/pc', replace: true }),
        }} />
      )}
    </Frame>
  )
}
