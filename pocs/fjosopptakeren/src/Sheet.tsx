import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { calm } from './Stage'

const SPRING = 'linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.043,1.046 24.7%,1.014 34.5%,.999 46%,1)'

/** A sheet from the bottom. It follows the finger, and closes past 45 % of its height or with a flick down. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: (close: (then?: () => void) => void) => ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: number; at: number; when: number; speed: number } | undefined>(undefined)
  const closing = useRef(false)

  const place = () => new DOMMatrix(getComputedStyle(sheet.current!).transform).m42
  const hold = (y: number) => {
    const el = sheet.current!
    for (const animation of el.getAnimations()) animation.cancel()
    el.style.transform = `translateY(${y}px)`
  }
  function glide(from: number, to: number, ms: number, easing: string) {
    const el = sheet.current!
    hold(to)
    const show = to ? 0 : 1
    scrim.current!.animate([{ opacity: getComputedStyle(scrim.current!).opacity }, { opacity: show }], { duration: calm() ? 120 : ms * 0.6, fill: 'forwards' })
    return calm()
      ? el.animate([{ opacity: 1 - show, transform: 'none' }, { opacity: show, transform: 'none' }], 120)
      : el.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], { duration: ms, easing })
  }
  function close(then?: () => void) {
    if (closing.current) return
    closing.current = true
    glide(place(), sheet.current!.offsetHeight, 260, 'cubic-bezier(.32,.72,0,1)').finished.then(() => { onClose(); then?.() }, onClose)
  }

  useEffect(() => {
    const before = document.activeElement
    glide(sheet.current!.offsetHeight, 0, 480, 'cubic-bezier(.22,1,.36,1)')
    sheet.current!.focus({ preventScroll: true })
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }) }
  }, [])

  const start = (event: PointerEvent) => {
    if (closing.current || (event.target as Element).closest('button, input')) return
    const y = place()
    hold(y)
    drag.current = { from: event.clientY - y, at: event.clientY, when: event.timeStamp, speed: 0 }
    sheet.current!.setPointerCapture(event.pointerId)
  }
  const follow = (event: PointerEvent) => {
    const held = drag.current
    if (!held) return
    const passed = event.timeStamp - held.when
    if (passed > 0) held.speed = held.speed * 0.4 + ((event.clientY - held.at) / passed) * 0.6
    held.at = event.clientY; held.when = event.timeStamp
    const y = event.clientY - held.from
    hold(y < 0 ? y / 6 : y) // it gives a little upwards, and no more
  }
  const drop = (event: PointerEvent) => {
    const held = drag.current
    if (!held) return
    drag.current = undefined
    const y = place(), speed = event.timeStamp - held.when > 80 ? 0 : held.speed
    if (y > sheet.current!.offsetHeight * 0.45 || speed > 0.5) close()
    else glide(y, 0, 480, SPRING)
  }

  return (
    <div className="lv-over-page">
      <div className="lv-scrim" ref={scrim} onClick={() => close()} />
      <div
        className="lv-sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
        onPointerDown={start} onPointerMove={follow} onPointerUp={drop} onPointerCancel={drop}
        onKeyDown={(event) => { if (event.key === 'Escape') close() }}
      >
        <span className="lv-grab" aria-hidden="true" />
        {children(close)}
      </div>
    </div>
  )
}
