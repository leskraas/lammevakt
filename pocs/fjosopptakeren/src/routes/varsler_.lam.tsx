import { createFileRoute } from '@tanstack/react-router'
import { silentNumbers } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { Retry } from '../Retry'
import { Proof } from '../screens/Proof'
import { useAsked } from '../useAsked'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/varsler_/lam')({ component: Page, head: () => ({ meta: [{ title: 'Lam den fant, Lammevakt' }] }) })

function Page() {
  const { answer, isSilent, again } = useAsked<Awaited<ReturnType<typeof silentNumbers>> & { now?: number }>(silentNumbers)
  return <Proof test={answer} silent={isSilent ? <><p className="lv-muted" role="status">Får ikke kontakt med Lammevakt.</p><Retry ask={again} onGone={toTitle} /></> : undefined} slip={useMarkSlip()} />
}
