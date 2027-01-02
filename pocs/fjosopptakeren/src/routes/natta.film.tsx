import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo } from 'react'
import { night } from '../api'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { nightOf } from '../night'
import { NoPicture, PictureWaits } from '../parts'
import { Retry } from '../Retry'
import { Film } from '../screens/Film'
import { useAsked } from '../useAsked'
import { useFilm } from '../useFilm'
import { useNightPages } from '../useNight'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/natta/film')({
  head: () => ({ meta: [{ title: 'Natta på 40 sekunder, Lammevakt' }] }),
  component: Page,
})

/** The first picture of each ten minutes of the night, and the pictures of its lambs. */
function Page() {
  const { seen, silent, ask } = useNightPages(), { answer: told } = useAsked(useCallback(night, []))
  const slip = useMarkSlip(), film = useFilm()
  useEffect(toTitle, [])
  const span = seen && nightOf(seen.now), to = seen && Math.min(span!.to, seen.now)
  const happened = useMemo(() => (told && to ? [
    ...told.happened.filter(({ what }) => what === 'lamb' || what === 'helped'),
    ...told.notes.filter(({ isRight, isLogged }) => isRight !== false && !isLogged).map(({ at, picture, lambs }) => ({ at, picture, name: lambs === 1 ? 'Så et lam' : `Så ${lambs} lam` })),
  ].filter(({ at }) => at >= span!.from && at <= to).sort((a, b) => a.at - b.at) : []), [told, to])
  const pictures = useMemo(() => {
    if (!seen || !to) return []
    const all = new Map(seen.pictures.filter(({ receivedAt }) => receivedAt >= span!.from && receivedAt <= to).map(({ id, receivedAt }) => [id, { id, at: receivedAt }]))
    for (const { picture, at } of happened) if (picture && !all.has(picture)) all.set(picture, { id: picture, at })
    return [...all.values()].sort((a, b) => a.at - b.at)
  }, [seen, happened])
  if (!seen || pictures.length < 2) {
    return (
      <Frame title="Natta på 40 sekunder" back={{ to: '/natta', label: 'Natta' }} foot={slip}>
        {seen || silent ? <NoPicture>{seen && 'Ingen bilder fra natta ennå'}</NoPicture> : <PictureWaits>Henter natta</PictureWaits>}
        {!seen && silent && <div className="lv-body"><p className="lv-say" role="status">Får ikke kontakt med Lammevakt.</p><Retry ask={ask} onGone={toTitle} /></div>}
      </Frame>
    )
  }
  return <Film from={span!.from} to={to!} morning={span!.to} pictures={pictures} gaps={seen.gaps} happened={happened} slip={slip} {...film} />
}
