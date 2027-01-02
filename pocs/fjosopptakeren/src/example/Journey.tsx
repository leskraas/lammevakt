import { useEffect, useState, type ReactNode } from 'react'
import { reading } from '../clock'
import { EdgeLight, LIGHT } from '../EdgeLight'
import { FootNote, Frame } from '../Frame'
import { lambAlert, takenAlert } from '../lambing'
import { Slip } from '../parts'
import { Barn } from '../screens/Barn'
import { Lambing } from '../screens/Lambing'
import { Stage } from '../Stage'
import { Strip } from '../Strip'
import { MINUTE, timeOf } from '../times'
import { Ways, type WayProps } from '../way'
import { PlayedFilm, PlayedNight } from './PlayedNight'
import { Locked } from './Example'
import { ewe, eweWithLamb } from './pictures'

const PEOPLE = ['Mads', 'Kari'] as const
type Who = (typeof PEOPLE)[number]
type View = 'barn' | 'locked' | 'lambing' | 'night' | 'film' | 'other'

/** How long the barn is calm before the lamb comes. */
const CALM = 6_000

/** The first journey of #202 on one phone: the app's own screens and words, with both people's phones to switch between. Nothing finds the lamb here: it is played (`pnpm demo` has the real finding). */
export function Journey({ onLeave }: { onLeave: () => void }) {
  const [now, setNow] = useState(Date.now)
  const [began] = useState(Date.now)
  const [who, setWho] = useState<Who>('Mads')
  const [views, setViews] = useState<Record<Who, View>>({ Mads: 'barn', Kari: 'barn' })
  const [born, setBorn] = useState<number>()
  const [taken, setTaken] = useState<{ by: Who; at: number }>()
  const [isWrong, setWrong] = useState(false)
  const [isMore, setMore] = useState<number>()
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 500)
    const birth = setTimeout(() => { setBorn(Date.now()); setViews({ Mads: 'locked', Kari: 'locked' }) }, CALM)
    return () => { clearInterval(clock); clearTimeout(birth) }
  }, [])
  const view = views[who]
  const show = (next: View, whose = who) => setViews((before) => ({ ...before, [whose]: next }))

  const other = PEOPLE.find((one) => one !== who)!
  const head = (
    <div className="jo-head">
      {PEOPLE.map((one) => <button key={one} className="lv-word" aria-pressed={one === who} onClick={() => setWho(one)}>{one} sin telefon</button>)}
      <button className="lv-word" onClick={onLeave}>Avslutt</button>
    </div>
  )
  const MyWay = ({ to, ...rest }: WayProps) => <a {...rest} href="#" onClick={(event) => { event.preventDefault(); if (to === '/') show('barn'); else if (to.startsWith('/lamming')) show('lambing'); else show(to === '/natta' ? 'night' : to === '/natta/film' ? 'film' : 'other') }} />

  const from = born && born - MINUTE
  const isUnderWay = born !== undefined && !isWrong
  const steps = born === undefined ? [] : [{ kind: 'lamb' as const, at: born, from }, ...(isMore ? [{ kind: 'lamb' as const, at: isMore }] : [])]
  const name = born === undefined ? '' : `Lamming ${timeOf(born)}`
  const clock = steps.length ? reading(steps, now) : undefined

  let page: ReactNode
  if (view === 'locked' && born !== undefined) {
    const lamb = lambAlert(1, from, born), isTold = taken && taken.by !== who
    page = <Locked at={now} alert={isTold ? takenAlert(taken.by, name, taken.at) : lamb} before={isTold ? lamb : undefined} head={undefined} onOpen={() => show('lambing')} />
  } else if (view === 'night') page = <PlayedNight now={now} by={who} />
  else if (view === 'film') page = <PlayedFilm now={now} />
  else if (view === 'other') page = <Frame title="Lammevakt" back={{ to: '/', label: 'Fjøset' }}><div className="lv-body"><h2 className="lv-say">Denne siden er ikke med i fila.</h2><p className="lv-muted">Den er med i «pnpm demo».</p></div></Frame>
  else if (view === 'lambing' && isUnderWay) {
    page = (
      <Lambing
        name={name} picture={eweWithLamb()} lambs={steps.length} by={isMore ? `Logget av ${who}` : 'Sett av Lammevakt'} clock={clock}
        steps={[{ name: 'Pressveer' }, { name: 'Vannblære' }, ...steps.map(({ at }, i) => ({ name: `Lam ${i + 1}`, at: timeOf(at) }))]}
        taken={taken && { by: taken.by, at: timeOf(taken.at), mine: taken.by === who }}
        onTake={() => { setTaken({ by: who, at: Date.now() }); show('locked', other) }}
        onGiveBack={() => setTaken(undefined)}
        onWrong={isMore ? undefined : () => { setWrong(true); show('barn'); show('barn', other) }}
        onMark={(kind) => { if (kind === 'lamb' && !isMore) setMore(Date.now()) }}
      />
    )
  } else {
    page = (
      <Barn
        status={{ state: 'seeing', age: (now - began) % 5_000 }} picture={born === undefined ? ewe() : eweWithLamb()}
        hours={<Strip now={Math.floor(now / MINUTE) * MINUTE} gaps={[]} marks={[]} />}
        lambing={isUnderWay ? { id: 1, name, clock } : undefined}
        slip={isWrong ? <Slip text="Lam 1 er tatt tilbake" fact="Det samme lammet kommer ikke igjen" onUndo={() => setWrong(false)} /> : undefined}
        marks={<p className="lv-muted jo-waits">{born === undefined ? 'Om noen sekunder kommer det et lam.' : `${other} har også fått varselet. Bytt telefon øverst.`}</p>}
      />
    )
  }
  return (
    <Ways.Provider value={MyWay}>
      <FootNote.Provider value="Prøveversjon: lammet spilles av her, det er ikke funnet. Ingen ekte varsler.">
        <div className="lv-fill jo-journey">
          {head}
          <div className="jo-phone"><Stage id={`${who} ${view}`} move={view === 'locked' ? 'lock' : view === 'lambing' ? 'open' : 'fade'}>{page}</Stage></div>
          {born !== undefined && <EdgeLight ms={LIGHT.lamb} />}
          <p className="heard" role="status">{born !== undefined && 'Nytt lam i fjøset'}</p>
        </div>
      </FootNote.Provider>
    </Ways.Provider>
  )
}
