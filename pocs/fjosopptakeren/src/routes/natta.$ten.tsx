import { createFileRoute, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import type { Picture } from '../api'
import { MarkButtons, useMarkSlip } from '../MarkButtons'
import { Through } from '../Through'
import { dateOf, isTen, MINUTE, TEN, timeOf } from '../times'
import { useTen } from '../useTen'
import { useNightPages } from '../useNight'

/** What «Alle bildene» knows when a picture is tapped. It stays with the place in the history, also through a reload. */
declare module '@tanstack/react-router' {
  interface HistoryState {
    tapped?: { picture: Picture; now: number; top?: number }
  }
}

export const Route = createFileRoute('/natta/$ten')({
  beforeLoad: ({ params }) => {
    if (!isTen(params.ten)) throw notFound()
  },
  head: ({ params }) => ({ meta: [{ title: `${isTen(params.ten) ? `Bilder fra ${timeOf(Date.parse(params.ten))}` : 'Siden finnes ikke'}, Lammevakt` }] }),
  component: TenMinutes,
})

function TenMinutes() {
  const { tapped, __TSR_index: place } = useLocation().state
  const { history } = useRouter()
  const navigate = Route.useNavigate()
  const address = Route.useParams().ten
  const { ten, picture, now, pictures, at, near, silent, askAgain, show, back, on } = useTen(address, place, tapped, (ten) => {
    navigate({ to: '/natta/$ten', params: { ten }, replace: true, state: true, resetScroll: false }) // the list is still one step back
  })
  const left = useRef(false)
  const slip = useMarkSlip()
  const { opened } = useNightPages()
  useLayoutEffect(() => opened(tapped, address), [address])

  const start = Date.parse(ten), until = Math.min(start + TEN - MINUTE, now && now > start ? now : Infinity)
  return (
    <Through
      back={{ to: '/natta/bilder', label: 'Alle bildene', onGo: (event) => {
        if (!tapped || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault() // the list is the place before this one, so go there as the phone's own back does
        if (!left.current) history.back()
        left.current = true
      } }}
      tab="/natta" foot={<>{slip}<MarkButtons picture={picture} /></>}
      picture={picture} pictures={pictures} at={at} near={near} range={`${dateOf(start)}, ${timeOf(start)}–${timeOf(until)}`}
      silent={silent} askAgain={() => again()} show={show} previous={back} next={on}
    />
  )
  async function again() { await askAgain() }
}
