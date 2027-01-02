import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { letGo } from '../held'
import { tenOf } from '../times'
import { HOURS, NightPages, useNight, type Opened } from '../useNight'

export const Route = createFileRoute('/natta')({
  head: () => ({ meta: [{ title: 'Natta, Lammevakt' }] }),
  component: Night,
})

/** The pages that show the day, and so need it. */
const OF_THE_DAY = ['/natta', '/natta/bilder', '/natta/film']

/** Stays while any page of the night is open, so that going between them asks for nothing, and no picture is downloaded twice. */
function Night() {
  const { pathname } = useLocation()
  const day = useNight(OF_THE_DAY.includes(pathname.replace(/(.)\/$/, '$1')))
  const [hours, setHours] = useState(HOURS)
  const last = useRef<Opened>(undefined)
  const opened = (tapped: { picture: { receivedAt: number }; top?: number } | undefined, ten: string) =>
    void (last.current = tapped ? { ten: tenOf(tapped.picture.receivedAt), top: tapped.top } : { ten }) // the ones that were tapped, also when the farmer has gone on into others
  useEffect(() => letGo, [])
  return <NightPages.Provider value={{ ...day, hours, setHours, last, opened }}><Outlet /></NightPages.Provider>
}
