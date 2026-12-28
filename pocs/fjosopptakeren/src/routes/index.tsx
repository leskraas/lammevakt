import { createFileRoute } from '@tanstack/react-router'
import { MarkButtons, useMarkSlip } from '../MarkButtons'
import { sendWaiting, useMarks } from '../marks'
import { Retry } from '../Retry'
import { Barn } from '../screens/Barn'
import { shownOf, statusOf } from '../status'
import { Strip, StripWaits } from '../Strip'
import { MINUTE } from '../times'
import { useAlerts } from '../useAlerts'
import { useBarn } from '../useBarn'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/')({ component: Page })

function Page() {
  const { hours, ...seen } = useBarn()
  const { ask, now } = seen
  const { stored } = useMarks()
  const alerts = useAlerts()
  const slip = useMarkSlip(ask)
  const status = statusOf(seen)
  // Debt: until the alerts are built (piece C) nobody knows when one was sent, so a phone with alerts on says «Ingen varsel ennå» past the limit too.
  const words = status.state === 'gone' ? (status.past && alerts.on === false ? `Ikke varslet på denne ${alerts.device}` : 'Ingen varsel ennå') : undefined
  return (
    <Barn
      status={status}
      picture={shownOf(seen)}
      // Debt: the strip has only the marks made here since the app was opened. The rest are in the database, which «Fjøset» may not wake.
      hours={hours ? <Strip now={Math.floor(now() / MINUTE) * MINUTE} {...hours} marks={stored} words={words} /> : <StripWaits />}
      slip={slip}
      again={<Retry ask={() => { sendWaiting(); return ask() }} onGone={toTitle} />}
      noAlertsOn={alerts.on === false ? alerts.device : undefined}
      marks={<MarkButtons now={now} />}
    />
  )
}
