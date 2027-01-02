import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { Picture, PictureWaits, tick } from '../parts'
import type { Status } from '../status'
import { duration } from '../times'
import { Way } from '../way'

type Props = {
  status: Status
  picture?: { src: string; alt: string; old?: string; copy: string; ratio: number }
  /** Missing until it has been read. */
  alertsOn?: boolean
  device: 'telefonen' | 'PC-en'
  /** Lambs are alerted about too. Missing while nobody knows. */
  lambAlerts?: boolean
  isNight: boolean
  slip?: ReactNode
}

/** «Klar»: the camera sends, whether this phone gets alerts, and what there is to do before bed. */
export function Ready({ status, picture, alertsOn, device, lambAlerts, isNight, slip }: Props) {
  const isSending = status.state === 'seeing'
  const says = status.state === 'gone' ? `Ingen bilder siden ${status.since}.` : !isSending && status.state !== 'fetching' ? 'Kameraet sender ikke ennå.'
    : !alertsOn || lambAlerts === undefined ? 'Kameraet er klart.' : lambAlerts ? <>Alt er klart.{isNight && <><br />God natt.</>}</> : 'Du får beskjed når bildene stopper.'
  return (
    <Frame title="Lammevakt" behind={picture?.copy} dim={!!picture?.old} foot={<>
      {slip}
      <Way className="lv-btn" to="/folk/inviter">Inviter noen</Way>
      <Way className="lv-btn lv-bare" to="/">Til fjøset</Way>
    </>}>
      {picture ? <Picture {...picture} /> : <PictureWaits />}
      <div className="lv-body">
        <h2 className="lv-hello">{says}</h2>
        <ul className="lv-glass lv-rows">
          {isSending && <li className="lv-row"><span><b>Kameraet sender</b><small>Siste bilde for {duration(status.age).flat().join(' ')} siden</small></span>{tick}</li>}
          {alertsOn ? <li className="lv-row"><span><b>Varsler er på</b><small>Denne {device}</small></span>{tick}</li>
            : alertsOn === false && <li><Way className="lv-row" to="/varsler"><span><b>Varsler er av</b><small>Slå dem på for denne {device}</small></span>{chevronRight}</Way></li>}
        </ul>
      </div>
    </Frame>
  )
}
