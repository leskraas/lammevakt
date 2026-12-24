/** One step for each of `count`, from 0. With only one it is hidden and keeps its room. `says` is for a screen reader. */
export function Slider({ label, at, count, says, onMove }: { label: string; at: number; count: number; says: string; onMove: (to: number) => void }) {
  if (at < 0 || count < 2) return <div className="lv-slider" />
  return (
    <input className="lv-slider" type="range" aria-label={label} aria-valuetext={says} min={0} max={count - 1} value={at}
      style={{ '--at': at / (count - 1) } as React.CSSProperties} onChange={(event) => onMove(event.target.valueAsNumber)} />
  )
}
