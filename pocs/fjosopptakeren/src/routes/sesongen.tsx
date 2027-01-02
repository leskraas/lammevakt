import { createFileRoute, useHydrated, useLocation } from '@tanstack/react-router'
import { season } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { useLambingSlip } from '../lambings'
import { Retry } from '../Retry'
import { Season } from '../screens/Season'
import { yearOf } from '../season'
import { useAsked } from '../useAsked'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/sesongen')({ component: Page, head: () => ({ meta: [{ title: 'Sesongen, Lammevakt' }] }) })

function Page() {
  const { answer, isSilent, again } = useAsked(season)
  const isHydrated = useHydrated(), { hash } = useLocation()
  const markSlip = useMarkSlip(), slip = useLambingSlip()
  return (
    <Season
      year={answer?.year ?? yearOf(Date.now())} numbers={answer}
      back={isHydrated && hash === 'fodsler' ? { to: '/fodsler', label: 'Fødsler' } : { to: '/garden', label: 'Gården' }}
      silent={isSilent ? <><p className="lv-muted" role="status">Får ikke kontakt med Lammevakt.</p><Retry ask={again} onGone={toTitle} /></> : undefined}
      slip={markSlip ?? slip}
    />
  )
}
