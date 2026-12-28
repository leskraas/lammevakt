import { encode } from 'uqr'

/** A QR code, black on white with the four empty modules a camera needs round it. Its place stands empty until there is something to show. */
export function Code({ carries, label }: { carries?: string; label: string }) {
  if (!carries) return <div className="lv-code" />
  const { data, size } = encode(carries, { ecc: 'L', border: 4 })
  const dark = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : []))).join('')
  return <svg className="lv-code" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={label}><path d={dark} /></svg>
}
