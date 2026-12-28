import type { Reading } from './clock'

/** How close the limit is. It sits two thirds in; the last third is the time over. The striped part may have gone, or not. */
export const Limit = ({ gone, maybe, over, thin }: Pick<Reading, 'gone' | 'maybe' | 'over'> & { thin?: boolean }) => (
  <div className={thin ? 'lv-limit lv-thin' : 'lv-limit'} aria-hidden="true">
    <span><i className="lv-maybe" style={{ width: `${maybe * 100}%` }} /><i style={{ width: `${gone * 100}%` }} /></span>
    <span><i className="lv-gone-over" style={{ width: `${over * 100}%` }} /></span>
  </div>
)
