import { createFileRoute } from '@tanstack/react-router'
import { newest } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { Retry } from '../Retry'
import { Camera } from '../screens/Camera'
import { shownOf, statusOf } from '../status'
import { useNewest } from '../useNewest'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/kameraet')({ component: Page, head: () => ({ meta: [{ title: 'Kameraet, Lammevakt' }] }) })

function Page() {
  const seen = useNewest(newest)
  return <Camera status={statusOf(seen)} picture={shownOf(seen)} slip={useMarkSlip()} again={<Retry ask={seen.ask} onGone={toTitle} />} />
}
