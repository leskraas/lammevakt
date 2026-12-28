import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import { bell, bellOff, camera, chevronRight, moon, people } from '../icon'
import { Way } from '../way'

/** «Du, Kari og Per», and with more than three «Du, Kari, Per og 6 til». `others` are the ones beside the one who looks. */
export function whoIsIn(others: string[]) {
  const all = ['Du', ...others]
  if (all.length > 3) return `${all.slice(0, 3).join(', ')} og ${all.length - 3} til`
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} og ${all[all.length - 1]}` : all[0]
}

type Props = {
  camera: string
  alerts: string
  /** This phone gets none. */
  noAlerts?: boolean
  who: string
  slip?: ReactNode
}

/** «Gården»: how everything stands, and the way to it. */
export function Farm({ camera: cam, alerts, noAlerts, who, slip }: Props) {
  const rows = [
    ['/kameraet', 'Kameraet', cam, camera],
    ['/varsler', 'Varsler', alerts, noAlerts ? bellOff : bell],
    ['/folk', 'Hvem er med', who, people],
    ['/se-en-natt', 'Se en natt', 'Et tegnet eksempel', moon],
  ] as const
  return (
    <Frame title="Gården" tab="/garden" foot={slip}>
      <div className="lv-body">
        <ul className="lv-glass lv-rows">
          {rows.map(([to, name, now, mark]) => <li key={to}><Way className="lv-row" to={to}>{mark}<span><b>{name}</b><small>{now}</small></span>{chevronRight}</Way></li>)}
        </ul>
        <p className="lv-below">Bare de som er med, ser bildene fra fjøset.</p>
      </div>
    </Frame>
  )
}
