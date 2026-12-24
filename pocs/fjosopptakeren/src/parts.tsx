import { Fragment } from 'react'
import { barnIcon } from './icon'
import { clockTime, duration, MINUTE } from './times'
import type { useNewest } from './useNewest'

export const Num = ({ ms, words, over }: { ms: number; words: string; over?: boolean }) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {duration(ms).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)

/** The newest picture, dimmed and tagged when it is old, or the dashed frame without one. */
export function Shot({ picture, age, state }: Pick<ReturnType<typeof useNewest>, 'picture' | 'age' | 'state'>) {
  const old = state === 'blind' || (state !== 'seeing' && age >= MINUTE)
  const at = picture && clockTime(picture.receivedAt, age)
  return (
    <div className="lv-shot">
      {picture ? (
        <img className={old ? 'lv-img lv-old' : 'lv-img'} decoding="sync" src={picture.src} alt={`${old ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`} />
      ) : (
        <div className="no-picture">{barnIcon}</div>
      )}
      {picture && old && <span className="lv-tag">Gammelt bilde, {at}</span>}
    </div>
  )
}
