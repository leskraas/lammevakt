import { useState, type ReactNode } from 'react'
import type { Reading } from '../clock'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { earliest, type Born } from '../lambing'
import { HOUR, dateOf, inNorway, timeOf } from '../times'
import { Way } from '../way'
import { LambingRow } from './Barn'

/** How many are shown at first. */
const LATEST = 4

const dayOf = (at: number) => { const { year, month, day } = inNorway(at); return `${year} ${month} ${day}` }
/** «I natt, 03:13–04:45», «5. april, 11:31–14:10». */
function whenOf({ steps, end, state }: Born, now: number) {
  const from = earliest(steps[0]), to = end?.at, { hour, year } = inNorway(from)
  const isTonight = (hour >= 22 || hour < 6) && dayOf(from + 2 * HOUR) === dayOf(now)
  const day = isTonight ? 'I natt' : dayOf(from) === dayOf(now) ? 'I dag' : `${dateOf(from)}${year === inNorway(now).year ? '' : ` ${year}`}`
  return `${day}, ${timeOf(from)}${to && timeOf(to) !== timeOf(from) ? `–${timeOf(to)}` : ''}${state === 'finished' ? '' : '. Ikke avsluttet'}`
}

type Props = {
  year: number
  /** Every lambing, the last one to begin first. Missing until they come. */
  born?: Born[]
  /** How many lambs and lambings the season has. */
  lambs: number
  lambings: number
  clockOf: (born: Born) => Reading | undefined
  now: number
  /** What to say, and do, when they don't come. */
  silent?: ReactNode
  slip?: ReactNode
  onStart: () => void
}

/** «Fødsler»: the lambings under way with their clocks, and every one there has been. */
export function Births({ year, born, lambs, lambings, clockOf, now, silent, slip, onStart }: Props) {
  const [isAll, setAll] = useState(false)
  const going = born?.filter(({ state }) => state === 'on barn') ?? [], rest = born?.filter(({ state }) => state !== 'on barn') ?? []
  const shown = isAll ? rest : rest.slice(0, LATEST)
  return (
    <Frame title="Fødsler" right={<span className="lv-muted lv-small">Sesongen {year}</span>} tab="/fodsler" foot={<>
      {slip ?? <button className="lv-btn lv-main" type="button" onClick={onStart}>Fødsel i gang</button>}
      <Way className="lv-btn lv-bare" to="/sesongen#fodsler">Se hele sesongen</Way>
    </>}>
      <div className="lv-body">
        {silent ?? (born ? <>
          <p className="lv-num"><span className="lv-big"><span>{lambs}<span className="lv-unit"> lam</span></span></span>{' '}<span>i {lambings} lamming{lambings === 1 ? '' : 'er'}</span></p>
          {going.length ? going.map((one) => <LambingRow key={one.id} id={one.id} name={one.name} clock={clockOf(one)} />) : <p className="lv-muted lv-small">Ingen lamming i gang nå.</p>}
          {shown.length > 0 && (
            <ul className="lv-glass lv-rows">
              {shown.map((one) => (
                <li key={one.id}><Way className="lv-row" to={`/fodsel/${one.id}`}><span><b>{one.name}</b><small>{whenOf(one, now)}</small></span><span className="lv-much">{one.lambs} lam</span>{chevronRight}</Way></li>
              ))}
            </ul>
          )}
          {rest.length > shown.length && <><p className="lv-muted lv-small">Viser de siste.</p><button className="lv-btn" type="button" onClick={() => setAll(true)}>Vis alle {rest.length}</button></>}
          {!born.length && <p className="lv-muted">Her står hver lamming med tidene sine, når den første er i gang.</p>}
        </> : <><p className="lv-num-waits" role="status">Henter lammingene</p><div className="lv-glass lv-row-waits" /></>)}
      </div>
    </Frame>
  )
}
