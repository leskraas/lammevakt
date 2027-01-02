import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { Chip, NoContact, NoPicture, Picture, PictureWaits, tick } from '../parts'
import type { Status } from '../status'
import { duration } from '../times'
import { Way } from '../way'

type Props = {
  status: Status
  picture?: { src: string; alt: string; old?: string; copy: string; ratio: number }
  slip?: ReactNode
  /** «Still inn bildet», while pictures come. */
  framing?: ReactNode
  /** «Prøv igjen», for when there is no answer. */
  again: ReactNode
}

/** «Kameraet»: how old the last picture is, and what to look at in the barn when none come. */
export function Camera({ status, picture, slip, framing, again }: Props) {
  const { state } = status
  const isEmpty = state === 'empty', isGone = state === 'gone'
  return (
    <Frame back={{ to: '/garden', label: 'Gården' }} right={<Chip state={state} past={isGone && status.past} />} behind={picture?.copy} dim={!!picture?.old} tab="/garden" foot={<>
      {slip}
      {state === 'seeing' && framing}
      {state === 'silent' ? again : <Way className={isEmpty ? 'lv-btn lv-main' : 'lv-btn lv-bare'} to="/kamera">{isEmpty ? 'Koble til kameraet' : 'Koble til på nytt'}</Way>}
    </>}>
      {isEmpty ? <NoPicture>Ingen bilder ennå</NoPicture> : picture ? <Picture {...picture} /> : state === 'silent' ? <NoPicture /> : <PictureWaits />}
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>{isEmpty ? 'Kameraet er ikke koblet til.' : isGone ? `Ingen bilder siden ${status.since}.` : 'Kameraet'}</h1>
        {state === 'silent' ? <NoContact last={status.last} /> : (
          <ul className="lv-glass lv-rows">
            {isEmpty || isGone ? <>
              <li className="lv-row"><span><b>Er kameraet på?</b><small>Se etter lys på kameraet</small></span></li>
              <li className="lv-row"><span><b>Har fjøset nett?</b><small>Se om 4G-ruteren lyser</small></span></li>
            </> : <>
              <li className="lv-row"><span><b>Siste bilde</b><small>{state === 'seeing' ? `For ${duration(status.age).flat().join(' ')} siden` : 'Henter siste bilde'}</small></span>{state === 'seeing' && tick}</li>
              <li><Way className="lv-row" to="/tall"><span><b>Tall for 7 dager</b><small>Hull og bilder</small></span>{chevronRight}</Way></li>
            </>}
          </ul>
        )}
      </div>
    </Frame>
  )
}
