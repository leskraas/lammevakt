import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'

const OUT = 'cubic-bezier(.22,1,.36,1)'
/** Let go past this much of its height, or faster than this many pixels in a millisecond, and it closes. */
const FAR = 0.45, FAST = 0.5

type Props = {
  label: string
  /** When it begins to go. */
  onClosing?: () => void
  /** When it is off the screen. */
  onClosed: () => void
  /** `close` sends it away. */
  children: (close: () => void) => ReactNode
}

/**
 * A sheet from the bottom, over the page. It follows the finger from its handle, and closes past 45 % or with a flick, on Escape and on a tap
 * outside. A new move starts from where it is. The browser's own dialog keeps the page behind out of reach, and gives the focus back.
 */
export function Sheet({ label, onClosing, onClosed, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), sheet = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: number; began: number; last: number; at: number; speed: number }>(undefined)
  const isClosing = useRef(false)

  /** Moves it to `y` of its own height, from where it is now. */
  function move(y: 0 | 1, ms: number, then?: () => void) {
    const mine = sheet.current!, dark = scrim.current!
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = { transform: getComputedStyle(mine).transform, opacity: getComputedStyle(mine).opacity }, darkFrom = getComputedStyle(dark).opacity
    for (const one of [...mine.getAnimations(), ...dark.getAnimations()]) one.cancel()
    mine.style.transform = ''
    const options = { duration: isCalm ? 120 : ms, easing: isCalm ? 'ease' : OUT, fill: 'both' } as const
    dark.animate([{ opacity: darkFrom }, { opacity: 1 - y }], options)
    mine.animate([from, isCalm ? { transform: 'none', opacity: 1 - y } : { transform: `translateY(${y * 100}%)`, opacity: 1 }], options).finished.then(then, () => {}) // another move took over
  }

  useLayoutEffect(() => {
    const mine = dialog.current!
    mine.showModal()
    sheet.current!.focus({ preventScroll: true }) // not the field: the keyboard would cover what the sheet says
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (isCalm) sheet.current!.style.opacity = '0'
    else sheet.current!.style.transform = 'translateY(100%)'
    move(0, 480)
    sheet.current!.style.opacity = ''
    return () => mine.close()
  }, [])

  function close() {
    if (isClosing.current) return
    isClosing.current = true
    onClosing?.()
    move(1, 280, onClosed)
  }

  function grab(event: PointerEvent<HTMLDivElement>) {
    if (isClosing.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const mine = sheet.current!, now = new DOMMatrix(getComputedStyle(mine).transform).m42
    for (const one of mine.getAnimations()) one.cancel()
    mine.style.transform = `translateY(${now}px)`
    drag.current = { from: event.clientY - now, began: now, last: event.clientY, at: event.timeStamp, speed: 0 }
  }
  function follow(event: PointerEvent) {
    const mine = drag.current
    if (!mine) return
    const ms = event.timeStamp - mine.at
    if (ms > 0) Object.assign(mine, { speed: (event.clientY - mine.last) / ms, last: event.clientY, at: event.timeStamp })
    const y = Math.max(0, event.clientY - mine.from)
    sheet.current!.style.transform = `translateY(${y}px)`
  }
  function letGo(event: PointerEvent) {
    const mine = drag.current
    if (!mine) return
    drag.current = undefined
    const isStill = event.timeStamp - mine.at > 100
    if (event.type !== 'pointercancel' && ((!isStill && mine.speed > FAST) || event.clientY - mine.from > FAR * sheet.current!.offsetHeight)) close()
    else move(0, 480)
  }

  return (
    <dialog className="lv-over-page" ref={dialog} aria-label={label} onCancel={(event) => { event.preventDefault(); close() }}>
      <div className="lv-scrim" ref={scrim} onClick={close} />
      <div className="lv-sheet" ref={sheet} tabIndex={-1}>
        <div className="lv-handle" onPointerDown={grab} onPointerMove={follow} onPointerUp={letGo} onPointerCancel={letGo}><i className="lv-grab" /></div>
        {children(close)}
      </div>
    </dialog>
  )
}
