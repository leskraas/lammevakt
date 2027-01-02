import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { myAddress } from '../alerts'
import { alertChoices, newest } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { Ready } from '../screens/Ready'
import { shownOf, statusOf } from '../status'
import { inNorway, PATIENCE } from '../times'
import { useAlerts } from '../useAlerts'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/klar')({ component: Page, head: () => ({ meta: [{ title: 'Klar, Lammevakt' }] }) })

/** Where setting up the camera ends. */
function Page() {
  const seen = useNewest(newest), { on, device } = useAlerts()
  const [lambAlerts, setLambAlerts] = useState<boolean>()
  useEffect(() => {
    if (on) myAddress().then((endpoint) => alertChoices({ data: { endpoint }, signal: AbortSignal.timeout(3 * PATIENCE) })).then((said) => setLambAlerts(said.lambAlerts), () => {})
  }, [on])
  const { hour } = inNorway(seen.now())
  return <Ready status={statusOf(seen)} picture={shownOf(seen)} alertsOn={on} device={device} lambAlerts={lambAlerts} isNight={hour >= 20 || hour < 6} slip={useMarkSlip()} />
}
