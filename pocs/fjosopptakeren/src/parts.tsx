import { Fragment, type ReactNode } from 'react'
import { barnIcon, check } from './icon'
import { clockTime, duration, MINUTE } from './times'
import type { useNewest } from './useNewest'

type NumProps = { words: string; over?: boolean } & ({ ms: number } | { minutes: number })
/** The one number on a screen. `minutes` stays in minutes, also from an hour on: «60 min». */
export const Num = ({ words, over, ...long }: NumProps) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {('ms' in long ? duration(long.ms) : [[long.minutes, 'min'] as const]).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)

/** A picture from the barn, whole. An old one is dimmed, and its tag says so. */
export const Picture = ({ src, alt, old }: { src: string; alt: string; old?: string }) => (
  <div className="lv-shot">
    <img className={old ? 'lv-img lv-old' : 'lv-img'} decoding="sync" draggable={false} src={src} alt={alt} />
    {old && <span className="lv-tag">Gammelt bilde, {old}</span>}
  </div>
)

type Shown = Pick<ReturnType<typeof useNewest>, 'picture' | 'age' | 'state'>

/** Whether the picture is too old to show the barn as it is now. */
export const isOld = ({ age, state }: Omit<Shown, 'picture'>) => state === 'blind' || (state !== 'seeing' && age >= MINUTE)

/** The newest picture, dimmed and tagged when it is old, or the dashed frame without one. */
export function Shot({ picture, age, state }: Shown) {
  if (!picture) return <div className="lv-shot"><div className="no-picture">{barnIcon}</div></div>
  const old = isOld({ age, state })
  const at = clockTime(picture.receivedAt, age)
  return <Picture src={picture.src} alt={`${old ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`} old={old ? at : undefined} />
}

/** The white tick of what is stored. */
export const tick = <span className="lv-tick">{check}</span>

/** What just happened, in the one place above the marks. «Angre» comes only when the answer has: `onUndo` is missing until then. */
export const Slip = ({ text, fact, saving, onUndo, undoName }: { text: string; fact?: string; saving?: boolean; onUndo?: () => void; undoName?: string }) => (
  <div className="lv-slip">
    {!saving && tick}
    <p>{text}{fact && <small>{fact}</small>}</p>
    {saving && <span className="lv-muted">Lagrer</span>}
    {onUndo && <button className="lv-word" onClick={onUndo} aria-label={undoName}>Angre</button>}
  </div>
)

export type MarkKind = 'helped' | 'lamb'
/** The two marks, always lowest on the screen. */
export const Marks = ({ lambs = 0, onMark }: { lambs?: number; onMark: (kind: MarkKind) => void }) => (
  <div className="lv-two">
    <button className="lv-btn" onClick={() => onMark('helped')}>Måtte hjelpe</button>
    <button className="lv-btn" onClick={() => onMark('lamb')}>{lambs ? `Lam ${lambs + 1} født nå` : 'Lam født nå'}</button>
  </div>
)

/** Dashed for what we don't know. */
export const Later = ({ children }: { children: ReactNode }) => <p className="lv-later">{children}</p>
