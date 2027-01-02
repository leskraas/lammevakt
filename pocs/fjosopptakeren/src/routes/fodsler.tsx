import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { births } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { clockOf, start, useLambingSlip } from '../lambings'
import { Retry } from '../Retry'
import { Births } from '../screens/Births'
import { NameSheet } from '../screens/BirthSheets'
import { ofSeason, seasonOf } from '../season'
import { useAsked } from '../useAsked'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/fodsler')({ component: Page, head: () => ({ meta: [{ title: 'Fødsler, Lammevakt' }] }) })

function Page() {
  const router = useRouter()
  const { answer, isSilent, now, again, clock } = useAsked(births)
  const [isStarting, setStarting] = useState(false)
  const markSlip = useMarkSlip(), lambingSlip = useLambingSlip()
  const born = answer?.born, year = seasonOf(born ?? [], answer?.now ?? Date.now()), mine = ofSeason(born ?? [], year)

  async function begin(name: string) {
    const done = await start(name, clock())
    if (done?.lambing) router.navigate({ to: '/lamming/$id', params: { id: `${done.lambing}` } })
  }
  return <>
    <Births
      year={year} born={born} lambs={mine.reduce((sum, { lambs }) => sum + lambs, 0)} lambings={mine.length}
      clockOf={(one) => clockOf(one, now)} now={now}
      silent={isSilent ? <><p className="lv-muted" role="status">Får ikke kontakt med Lammevakt.</p><Retry ask={again} onGone={toTitle} /></> : undefined}
      slip={markSlip ?? lambingSlip}
      onStart={() => setStarting(true)}
    />
    {isStarting && <NameSheet title="Fødsel i gang" save="Start klokka" onSave={begin} onClosed={() => setStarting(false)} />}
  </>
}
