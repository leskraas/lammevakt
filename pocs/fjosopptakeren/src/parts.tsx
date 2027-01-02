import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { barnIcon, check, dashedRing, ringWithDot, ringWithSlash } from './icon'
import { useGoingButton } from './Retry'
import { duration, MINUTE } from './times'
import { toTitle } from './usePassOn'

type NumProps = { words: string; over?: boolean } & ({ ms: number } | { minutes: number; hours?: boolean })
/** The one number on a screen. `minutes` stays in minutes, also from an hour on: «60 min». With `hours` it is «1 t». */
export const Num = ({ words, over, ...long }: NumProps) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {('ms' in long ? duration(long.ms) : long.hours && long.minutes >= 60 ? duration(long.minutes * MINUTE) : [[long.minutes, 'min'] as const]).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)

type Whole = { src: string; alt: string; old?: string; ratio?: number }
const shape = (ratio?: number) => (ratio ? { '--ratio': ratio } as CSSProperties : undefined)

/** A picture from the barn, whole. An old one is dimmed, and its tag says so. */
export const Picture = ({ src, alt, old, ratio }: Whole) => (
  <div className="lv-shot" style={shape(ratio)}>
    <img className={old ? 'lv-img lv-old' : 'lv-img'} decoding="sync" draggable={false} src={src} alt={alt} />
    {old && <span className="lv-tag">Gammelt bilde, {old}</span>}
  </div>
)

/** The picture's place while it is on its way. `children` says so, once on a page. */
export const PictureWaits = ({ children, ratio }: { children?: string; ratio?: number }) => (
  <div className="lv-shot lv-waits" style={shape(ratio)}>{children && <span className="lv-tag" role="status">{children}</span>}</div>
)

/** Where there is no picture to show, and never an example of one. */
export const NoPicture = ({ children }: { children?: ReactNode }) => <div className="lv-shot lv-none">{barnIcon}{children}</div>

/** Whether the camera sends, in a shape and in words. */
export function Chip({ state, past }: { state: 'fetching' | 'empty' | 'silent' | 'seeing' | 'gone'; past?: boolean }) {
  const says = { fetching: null, empty: null, silent: <>{dashedRing}Vet ikke</>, seeing: <>{ringWithDot}Kameraet sender</>, gone: <>{ringWithSlash}Ser ikke fjøset</> }[state]
  return <p className={past ? 'lv-chip lv-over' : 'lv-chip'} role="status">{says}</p>
}

/** What to say when Lammevakt gives no answer. `last`: when it last did. */
export const NoContact = ({ last }: { last?: string }) => (
  <div role="status">
    <h2 className="lv-say">Får ikke kontakt med Lammevakt.</h2>
    <p className="lv-muted lv-after">{last && `Sist kontakt ${last}. `}Ingen varsler kommer fram så lenge det varer.</p>
  </div>
)

/** The white tick of what is stored. */
export const tick = <span className="lv-tick">{check}</span>

type SlipProps = {
  text: string
  fact?: string
  saving?: boolean
  onUndo?: () => void
  undoName?: string
  /** What is not stored: a dashed strip, with «Prøv igjen». */
  onAgain?: () => void
  busy?: boolean
  /** Nothing was stored, and the same again won't be: dashed, and without the tick. */
  isNot?: boolean
}
/** What just happened, in the one place above the marks. «Angre» comes only when the answer has: `onUndo` is missing until then. */
export const Slip = ({ text, fact, saving, onUndo, undoName, onAgain, busy, isNot }: SlipProps) => (
  <div className={onAgain || isNot ? 'lv-slip lv-failed' : 'lv-slip'}>
    {!onAgain && !isNot && (saving ? <span className="lv-tick lv-tick-waits" /> : tick)}
    <p>{text}{fact && <small>{fact}</small>}</p>
    {saving && <span className="lv-muted">Lagrer</span>}
    {onAgain ? <Going busy={busy} onTap={onAgain}>Prøv igjen</Going> : onUndo && <Going busy={busy} onTap={onUndo} name={undoName}>Angre</Going>}
  </div>
)

/** A word that is a button, and goes away with the strip it stands in. */
const Going = ({ busy, onTap, name, children }: { busy?: boolean; onTap: () => void; name?: string; children: string }) => (
  <button className="lv-word" ref={useGoingButton(toTitle)} type="button" onClick={onTap} aria-label={name} aria-busy={busy}>{children}</button>
)

export type MarkKind = 'helped' | 'lamb'
type MarksProps = {
  lambs?: number
  /** «Vannblære» in the first one's place, for as long as it is the next step. */
  onWaterBag?: () => void
  onMark: (kind: MarkKind) => void
  /** A tap does something. */
  ready?: boolean
  /** The time of the picture they mark. Without it they mark now. */
  at?: string
}
/** The two marks, always lowest on the screen. */
export const Marks = ({ lambs = 0, onMark, onWaterBag, ready = true, at }: MarksProps) => (
  <div className="lv-two lv-marks">
    {(['helped', 'lamb'] as const).map((kind) => (
      <button key={kind} type="button" className="lv-btn" aria-disabled={!ready} onClick={() => ready && (kind === 'helped' && onWaterBag ? onWaterBag() : onMark(kind))}>
        <span>{kind === 'helped' ? (onWaterBag ? 'Vannblære' : 'Måtte hjelpe') : `${lambs ? `Lam ${lambs + 1}` : 'Lam'} født${at === undefined ? ' nå' : ''}`}{at !== undefined && <>{' '}<small>{at}</small></>}</span>
      </button>
    ))}
  </div>
)

type StepsProps = {
  /** One without a time has not happened, as far as anybody knows. `missing`: its own word for that. */
  steps: { name: string; at?: string; missing?: string }[]
  /** What stands in the time's place. */
  missing: string
}
/** The steps of a lambing in a line. The last one with a time is where it is now. */
export const LineOfSteps = ({ steps, missing }: StepsProps) => {
  const here = steps.findLastIndex((step) => step.at)
  return (
    <ol className="lv-line-of-steps">
      {steps.map((step, i) => (
        <li key={step.name} className={step.at ? (i === here ? 'lv-has lv-here' : 'lv-has') : undefined}>
          <span>{step.name}<small>{step.at ?? step.missing ?? missing}</small></span>
        </li>
      ))}
    </ol>
  )
}
