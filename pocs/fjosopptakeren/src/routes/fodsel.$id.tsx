import { createFileRoute, notFound } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { birth } from '../api'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { finish, removeStep, rename, setTime, useLambingSlip } from '../lambings'
import { Retry } from '../Retry'
import { Birth } from '../screens/Birth'
import { NameSheet, TimeSheet } from '../screens/BirthSheets'
import { useAsked } from '../useAsked'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/fodsel/$id')({
  beforeLoad: ({ params }) => {
    if (!/^[1-9]\d{0,8}$/.test(params.id)) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Lamming, Lammevakt' }] }),
  component: Page,
})

function Page() {
  const id = Number(Route.useParams().id)
  const { answer, isSilent, now, again, clock } = useAsked(useCallback((options: { signal: AbortSignal }) => birth({ data: id, ...options }), [id]), id)
  const [open, setOpen] = useState<'name' | number>() // a step by its id
  const markSlip = useMarkSlip(), slip = useLambingSlip()
  const born = answer?.born
  if (!born) {
    return (
      <Frame back={{ to: '/fodsler', label: 'Fødsler' }} tab="/fodsler" foot={markSlip ?? slip}>
        <div className="lv-body">
          {isSilent ? <><h1 className="lv-say" role="status" tabIndex={-1}>Får ikke kontakt med Lammevakt.</h1><Retry ask={again} onGone={toTitle} /></>
            : answer ? <h1 className="lv-say" role="status" tabIndex={-1}>Lamminga er ikke i lista.</h1>
            : <><p className="lv-num-waits" role="status">Henter lamminga</p><div className="lv-glass lv-row-waits" /></>}
        </div>
      </Frame>
    )
  }
  const at = born.steps.findIndex((step) => step.id === open)
  const close = () => setOpen(undefined)
  return <>
    <Birth
      born={born} alerts={answer.alerts} slip={markSlip ?? slip}
      onName={() => setOpen('name')} onStep={(i) => setOpen(born.steps[i].id)}
      onDone={born.state === 'under way' ? () => finish(born, clock()) : undefined}
    />
    {open === 'name' && <NameSheet name={born.isNamed ? born.name : ''} save="Lagre navn" onSave={(name) => rename(born, name)} onClosed={close} />}
    {at >= 0 && <TimeSheet key={open} born={born} at={at} now={now} onSave={(to) => setTime(born, at, to)} onRemove={() => removeStep(born, at)} onClosed={close} />}
  </>
}
