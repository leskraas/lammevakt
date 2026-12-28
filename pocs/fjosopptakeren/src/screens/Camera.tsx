import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { Chip, Shot, tick, type State } from '../parts'
import { clockTime, duration } from '../times'
import { Way } from '../way'

type Props = {
  picture: { id: string; receivedAt: number; src: string } | null
  age: number
  state: State
  /** «Prøv igjen», when the app gets no answer. */
  retry?: ReactNode
}

/** «Kameraet»: whether pictures come, and what to look at when they don't. */
export function Camera({ picture, age, state, retry }: Props) {
  const isMissing = state === 'blind' || state === 'waiting'
  const title = state === 'blind' && picture ? `Ingen bilder siden ${clockTime(picture.receivedAt, age)}.` : state === 'waiting' ? 'Kameraet er ikke koblet til.' : 'Kameraet'
  return (
    <Frame
      back={{ to: '/garden', label: 'Gården' }}
      right={<Chip state={state} age={age} />}
      behind={picture?.src}
      tab="/garden"
      foot={<>
        {retry}
        <Way className={state === 'waiting' ? 'lv-btn lv-main' : 'lv-btn lv-bare'} to="/kamera">{state === 'waiting' ? 'Koble til kameraet' : 'Koble til på nytt'}</Way>
      </>}
    >
      <Shot picture={picture as Parameters<typeof Shot>[0]['picture']} age={age} state={state} />
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>{title}</h1>
        <ul className="lv-glass lv-rows">
          {isMissing ? <>
            <li className="lv-row"><span><b>Er kameraet på?</b><small>Se etter lys på kameraet</small></span></li>
            <li className="lv-row"><span><b>Har fjøset nett?</b><small>Se om 4G-ruteren lyser</small></span></li>
          </> : (
            <li className="lv-row">
              <span><b>Siste bilde</b><small>{state === 'fetching' ? 'Henter siste bilde' : state === 'silent' ? 'Får ikke kontakt med Lammevakt' : `For ${duration(age).flat().join('\u00a0')} siden`}</small></span>
              {state === 'seeing' && age < 60_000 && tick}
            </li>
          )}
          {state !== 'waiting' && <li><Way className="lv-row" to="/tall"><span><b>Tall for 7 dager</b><small>Hull og bilder</small></span>{chevronRight}</Way></li>}
        </ul>
      </div>
    </Frame>
  )
}
