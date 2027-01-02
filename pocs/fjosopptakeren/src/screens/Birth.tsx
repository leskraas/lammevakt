import type { ReactNode } from 'react'
import type { Told } from '../births.server'
import { long } from '../clock'
import { Frame } from '../Frame'
import { earliest, lateWords, stepName, type Born } from '../lambing'
import { dateOf, MINUTE, timeOf } from '../times'

type Props = {
  born: Born
  alerts: Told[]
  slip?: ReactNode
  onName: () => void
  /** Opens the time of a step. */
  onStep: (i: number) => void
  /** «Ferdig», for one that is under way and no longer on «Fjøset». */
  onDone?: () => void
}

const spanOf = ({ at, from = at }: { at: number; from?: number }) => (timeOf(from) === timeOf(at) ? timeOf(at) : <>{timeOf(from)}–<wbr />{timeOf(at)}</>)
const NOT_SENT = { trying: 'Ikke sendt, prøver igjen', nobody: 'Ikke sendt. Ingen har slått på varsler', late: 'Ikke sendt' }
const answerOf = ({ by, rang, answeredAt, why }: Told) => (by ? `${by} svarte ${timeOf(answeredAt!)}` : rang ? `Nødvarselet bekreftet ${timeOf(answeredAt!)}` : why ? NOT_SENT[why] : 'Sendt, ikke bekreftet')
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** One lambing: its name, each step with its time and who logged it, and the alerts about it. */
export function Birth({ born, alerts, slip, onName, onStep, onDone }: Props) {
  const { name, isNamed, state, lambs, steps, end } = born, began = earliest(steps[0])
  const isWide = steps.some(({ at, from = at }) => timeOf(from) !== timeOf(at))
  const last = steps.at(-1)!
  return (
    <Frame
      back={state === 'on barn' ? { to: `/lamming/${born.id}`, label: 'Lamminga' } : { to: '/fodsler', label: 'Fødsler' }}
      right={<span className="lv-muted lv-small">{dateOf(began)}</span>} tab="/fodsler"
      foot={slip ?? (onDone && <button className="lv-btn" type="button" onClick={onDone}>Ferdig</button>)}
    >
      <div className={isWide ? 'lv-body lv-wide-times' : 'lv-body'}>
        <div className="lv-pair lv-named"><h1 className="lv-say" tabIndex={-1}>{name}</h1><button className="lv-word" type="button" onClick={onName}>{isNamed ? 'Endre navn' : 'Gi den navn'}</button></div>
        <p className="lv-num"><span className="lv-big"><span>{lambs}<span className="lv-unit"> lam</span></span></span>{end && <>{' '}<span>på {long(Math.floor(end.at / MINUTE) - Math.floor(began / MINUTE))}</span></>}</p>
        <ul className="lv-glass lv-rows lv-times">
          {steps.map((step, i) => (
            <li className="lv-row" key={step.id}>
              <time>{spanOf(step)}</time>
              <span><b>{stepName(steps, i)}</b><small>{step.corrected ? `Rettet av ${step.corrected}` : step.camera ? 'Sett av Lammevakt' : step.by ? `Logget av ${step.by}` : 'Fra Fødselsuret'}</small></span>
              <button className="lv-word" type="button" aria-label={`Endre ${stepName(steps, i)}`} onClick={() => onStep(i)}>Endre</button>
            </li>
          ))}
          {end && <li className="lv-row"><time>{timeOf(end.at)}</time><span><b>Ferdig</b><small>{end.by ?? 'Fra Fødselsuret'}</small></span></li>}
        </ul>
        {last.late && <p className="lv-muted lv-small">{lateWords(last.madeAt)}</p>}
        {alerts.length > 0 ? <>
          <h2 className="lv-h3">Varsler</h2>
          <ul className="lv-glass lv-rows lv-times">
            {alerts.map((alert, i) => <li className="lv-row" key={i}><time>{timeOf(alert.at)}</time><span><b>{capital(alert.title.replace(' i fjøset', ''))}</b><small>{answerOf(alert)}</small></span></li>)}
          </ul>
        </> : !last.late && <p className="lv-muted lv-small">Ingen varsler.</p>}
      </div>
    </Frame>
  )
}
