import { createFileRoute, notFound } from '@tanstack/react-router'
import { Around } from '../Around'
import { useMarkSlip } from '../MarkButtons'
import { timeOf } from '../times'

export const Route = createFileRoute('/natta/sett/$key')({
  beforeLoad: ({ params }) => {
    if (!/^[\da-f-]{36}$/.test(params.key)) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Det Lammevakt så, Lammevakt' }] }),
  component: Page,
})

/** The pictures around what the camera saw, for who is to say whether it was a lamb. */
function Page() {
  const sighting = Route.useParams().key, slip = useMarkSlip()
  return <Around key={sighting} asked={{ sighting }} back={{ to: '/natta', label: 'Natta' }} tab="/natta" name={({ at }) => `Sett ${timeOf(at)}`} gone="Notatet er borte." foot={() => slip} />
}
