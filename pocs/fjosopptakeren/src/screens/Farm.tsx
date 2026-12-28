import { Frame } from '../Frame'
import { bell, bellOff, camera, chevronRight, moon, people } from '../icon'
import { Way } from '../way'

type Props = {
  /** How each stands now. Empty while it is not known. */
  camera: string
  alerts: string
  who?: string
  /** This phone gets no alerts. */
  isDeaf?: boolean
}

/** «Gården»: how everything stands, and the way to it. */
export function Farm({ camera: cam, alerts, who, isDeaf }: Props) {
  const rows = [
    ['/kameraet', 'Kameraet', cam, camera],
    ['/varsler', 'Varsler', alerts, isDeaf ? bellOff : bell],
    ['/folk', 'Hvem er med', who, people],
    ['/se-en-natt', 'Se en natt', 'Et tegnet eksempel', moon],
  ] as const
  return (
    <Frame title="Gården" tab="/garden">
      <div className="lv-body">
        <ul className="lv-glass lv-rows">
          {rows.map(([to, name, now, mark]) => <li key={to}><Way className="lv-row" to={to}>{mark}<span><b>{name}</b>{now !== undefined && <small>{now || '\u00a0'}</small>}</span>{chevronRight}</Way></li>)}
        </ul>
        <p className="lv-below">Bare de som er med, ser bildene fra fjøset.</p>
      </div>
    </Frame>
  )
}
