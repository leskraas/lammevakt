import { createFileRoute, notFound } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Around } from '../Around'
import { letGo } from '../held'
import { SAID, useMarkSlip } from '../MarkButtons'
import { timeOf } from '../times'

export const Route = createFileRoute('/merkinger_/$id')({
  beforeLoad: ({ params }) => {
    if (!/^[1-9]\d{0,8}$/.test(params.id)) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Bildene av merkingen, Lammevakt' }] }),
  component: Page,
})

/** The pictures around a mark. */
function Page() {
  const mark = Number(Route.useParams().id), slip = useMarkSlip()
  useEffect(() => letGo, [])
  const name = ({ kind, at }: { kind?: keyof typeof SAID; at: number }) => `${SAID[kind!]} ${timeOf(at)}`
  return <Around key={mark} asked={{ mark }} back={{ to: '/merkinger', label: 'Merkinger' }} tab="/natta" name={name} gone="Merkingen er fjernet." none={(about) => `${name(about)} står fortsatt i lista.`} foot={() => slip} />
}
