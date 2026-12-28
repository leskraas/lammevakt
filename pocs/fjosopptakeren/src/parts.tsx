import { Fragment, useSyncExternalStore, type ReactNode } from 'react'
import { barn, check, dashedRing, ringWithDot, ringWithSlash } from './icon'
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

/** Where there is no picture: dashed, since nothing is known of the barn. */
export const NoPicture = ({ children }: { children?: ReactNode }) => <div className="lv-shot lv-none">{barn}{children}</div>

/** A picture on its way: a plain box as large as itself, and its words. */
export const PictureRoom = ({ children }: { children?: ReactNode }) => <div className="lv-shot lv-room">{children && <span className="lv-tag">{children}</span>}</div>

export type State = 'fetching' | 'silent' | 'waiting' | 'seeing' | 'blind'
type Shown = Pick<ReturnType<typeof useNewest>, 'picture' | 'age' | 'state'>

/** Whether the picture is too old to show the barn as it is now. */
export const isOld = ({ age, state }: Omit<Shown, 'picture'>) => state === 'blind' || state === 'silent' || (state !== 'seeing' && age >= MINUTE)

/** The newest picture, dimmed and tagged when it is old, or what stands in its place. */
export function Shot({ picture, age, state }: Shown) {
  if (!picture) return state === 'fetching' ? <PictureRoom /> : <NoPicture>{state === 'waiting' && <p>Ingen bilder ennå</p>}</NoPicture>
  const old = isOld({ age, state })
  const at = clockTime(picture.receivedAt, age)
  return <Picture src={picture.src} alt={`${old ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`} old={old ? at : undefined} />
}

/** Whether the camera sends, in the header. Empty while the page can't say. */
export function Chip({ state, age = 0 }: { state: State; age?: number }) {
  const says = {
    fetching: undefined, waiting: undefined,
    silent: <>{dashedRing}Vet ikke</>,
    blind: <>{ringWithSlash}Ser ikke fjøset</>,
    seeing: age < MINUTE ? <>{ringWithDot}Kameraet sender</> : <>{dashedRing}Venter</>,
  }[state]
  return <p className={state === 'blind' ? 'lv-chip lv-over' : 'lv-chip'} role="status">{says}</p>
}

const never = () => () => {}
/** A mouse, and not the width: the window can be narrow beside FoscamVMS. Null until the browser can say. */
export const useIsPc = () => useSyncExternalStore(never, () => matchMedia('(pointer: fine)').matches, () => null)
export const useThisPhone = () => (useIsPc() ? 'denne PC-en' : 'denne telefonen')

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
type MarksProps = {
  /** How many lambs the lambing under way has. */
  lambs?: number
  /** Marks a picture, not this moment: its time, which stands under the words. Empty until there is one. */
  picture?: string
  /** A tap would be lost, so the buttons must not look ready. */
  off?: boolean
  onMark: (kind: MarkKind) => void
}
/** The two marks, always lowest on the screen. */
export const Marks = ({ lambs = 0, picture, off, onMark }: MarksProps) => (
  <div className="lv-two lv-marks">
    {(['helped', 'lamb'] as const).map((kind) => (
      <button key={kind} className="lv-btn" type="button" aria-disabled={off} onClick={() => off || onMark(kind)}>
        {picture === undefined
          ? kind === 'helped' ? 'Måtte hjelpe' : lambs ? `Lam ${lambs + 1} født nå` : 'Lam født nå'
          : <span>{kind === 'helped' ? 'Måtte hjelpe' : 'Lam født'} <small>{picture || '\u00a0'}</small></span>}
      </button>
    ))}
  </div>
)

/** Dashed for what we don't know. */
export const Later = ({ children }: { children: ReactNode }) => <p className="lv-later">{children}</p>
