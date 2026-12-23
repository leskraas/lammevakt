import { Fragment } from 'react'
import { duration } from './times'

export const Num = ({ ms, words, over }: { ms: number; words: string; over?: boolean }) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {duration(ms).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)
