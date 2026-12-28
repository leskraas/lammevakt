import { useContext } from 'react'
import { FootNote } from '../Frame'
import { barn } from '../icon'

export type Alert = { id: string; title: string; body: string; when: string; onOpen: () => void }

/** A phone's own lock screen with our alerts on it, as the example shows them. */
export function LambAlert({ date, time, alerts, onOpen }: { date: string; time: string; alerts: Alert[]; onOpen: () => void }) {
  const note = useContext(FootNote)
  return (
    <div className="lv-page lv-lock">
      <main className="lv-main-part">
        <h1><span>{date}</span>{' '}<time>{time}</time></h1>
      </main>
      <div className="lv-foot">
        <ul role="log" aria-label="Varsler på låseskjermen">
          {alerts.map(({ id, title, body, when, onOpen: open }) => (
            <li key={id}><button className="lv-alert" onClick={open}>{barn}<span><b>{title}</b>{body}</span><small>{when}</small></button></li>
          ))}
        </ul>
        <button className="lv-btn lv-bare" onClick={onOpen}>Åpne Lammevakt</button>
      </div>
      {note && <p className="lv-note">{note}</p>}
    </div>
  )
}
