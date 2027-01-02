import type { ReactNode } from 'react'
import { chevronRight } from '../icon'
import { Way } from '../way'

type SwitchProps = { name: string; on: boolean; busy?: boolean; onTap: () => void }
/** A row that is turned on and off. The whole row is the button. */
const Switch = ({ name, on, busy, onTap }: SwitchProps) => (
  <li><button className="lv-row lv-switch" type="button" role="switch" aria-checked={on} aria-busy={busy} onClick={onTap}><span><b>{name}</b></span><i aria-hidden="true" /></button></li>
)

export type Choice = 'lambs' | 'limits' | 'blind' | 'again'
type Props = {
  on: Record<Choice, boolean>
  /** Lambs are looked for, and alerted about. */
  isLooking: boolean
  areLambsTold: boolean
  /** How many minutes without a picture give an alert. */
  minutes: number
  /** Who gets an alert nobody has answered: «Kari», or «deg». */
  next?: string
  busy?: Choice
  onChoose: (what: Choice, on: boolean) => void
}

/** What this phone is alerted about, and whether the next person is when nobody answers. */
export const AlertChoices = ({ on, isLooking, areLambsTold, minutes, next, busy, onChoose }: Props) => {
  const row = (what: Choice, name: string) => <Switch name={name} on={on[what]} busy={busy === what} onTap={() => onChoose(what, !on[what])} />
  return (
    <ul className="lv-glass lv-rows">
      {areLambsTold && isLooking ? row('lambs', 'Et nytt lam')
        : <li className="lv-row"><span><b>Et nytt lam</b><small>{isLooking ? 'Leter og noterer. Varsler ikke om lam ennå' : areLambsTold ? 'Leter ikke etter lam nå' : 'Leter ikke etter lam ennå'}</small></span></li>}
      {row('limits', 'En grense er nær eller passert')}
      {row('blind', `Ingen bilder på ${minutes} min`)}
      {row('again', `Igjen til ${next ?? 'neste'} etter 5 min uten svar`)}
    </ul>
  )
}

type MoreProps = {
  /** How the silent test stands. */
  found: string
  /** The emergency alert is turned on. */
  emergency?: boolean
  /** What became of its test. */
  tested?: string
  onTest: () => void
}
/** The way to «Lam den fant», and the emergency alert. */
export const AlertsMore = ({ found, emergency, tested, onTest }: MoreProps) => (
  <ul className="lv-glass lv-rows">
    <li><Way className="lv-row" to="/varsler/lam"><span><b>Lam den fant</b><small>{found}</small></span>{chevronRight}</Way></li>
    <li className="lv-row">
      <span><b>Nødvarsel</b><small role="status">{tested ?? `Gjentas til noen svarer. ${emergency ? 'Slått på' : 'Ikke slått på ennå'}`}</small></span>
      {emergency && <button className="lv-word" type="button" aria-label="Prøv nødvarselet" onClick={onTest}>Prøv</button>}
    </li>
  </ul>
)

/** The places of both while they are on their way, or what to say when they don't come. */
export const ChoicesWait = ({ children }: { children?: ReactNode }) => children ? <>{children}</> : <div className="lv-glass lv-choices-wait" role="status">Henter valgene</div>
