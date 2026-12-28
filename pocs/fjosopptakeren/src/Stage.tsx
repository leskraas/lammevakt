import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** How one page takes another's place: on from the right, back the same way, between tabs, a plain fade, a phone that locks, and an alert that is opened. */
export type Move = 'on' | 'back' | 'tab' | 'fade' | 'lock' | 'open'
type Layer = { id: string; node: ReactNode }

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const OUT = 'cubic-bezier(.22,1,.36,1)'

/**
 * Shows one page at a time. A tap in the middle of a move starts the next one from where the pages are, and the page on
 * its way out can't be tapped.
 */
export function Stage({ id, move, children }: { id: string; move: Move; children: ReactNode }) {
  const [shown, setShown] = useState<{ id: string; leaving?: Layer }>({ id })
  const last = useRef<ReactNode>(children)
  const box = useRef<HTMLDivElement>(null)
  if (shown.id !== id) setShown({ id, leaving: { id: shown.id, node: last.current } })
  useLayoutEffect(() => { last.current = children })

  useLayoutEffect(() => {
    const find = (name?: string) => [...(box.current?.children ?? [])].find((layer): layer is HTMLElement => (layer as HTMLElement).dataset.id === name)
    const next = find(id), old = find(shown.leaving?.id)
    if (!next || !old) return
    const done = () => setShown((now) => (now.id === id ? { id } : now))
    next.focus({ preventScroll: true }) // what had the focus is on its way out

    const running: Animation[] = []
    const run = (element: Element, to: Keyframe[], duration: number, easing = OUT) => {
      const from = element.getAnimations().length ? { transform: getComputedStyle(element).transform, opacity: getComputedStyle(element).opacity } : undefined
      for (const animation of element.getAnimations()) animation.cancel()
      const animation = element.animate(from ? [{ ...to[0], ...from }, ...to.slice(1)] : to, { duration, easing, fill: 'both' })
      running.push(animation)
      return animation
    }
    const wide = innerWidth > 700
    const kind = calm() ? 'calm' : wide && (move === 'on' || move === 'back') ? 'tab' : move
    old.style.zIndex = kind === 'back' || kind === 'open' ? '1' : '0'
    next.style.zIndex = kind === 'back' || kind === 'open' ? '0' : '1'
    let main: Animation
    if (kind === 'on') {
      main = run(next, [{ transform: 'translateX(100%)' }, { transform: 'none' }], 320)
      run(old, [{ transform: 'none', filter: 'none' }, { transform: 'translateX(-28%)', filter: 'brightness(.5)' }], 320)
    } else if (kind === 'back') {
      main = run(old, [{ transform: 'none' }, { transform: 'translateX(100%)' }], 280)
      run(next, [{ transform: 'translateX(-28%)', filter: 'brightness(.5)' }, { transform: 'none', filter: 'none' }], 280)
    } else if (kind === 'open') {
      run(old, [{ opacity: 1 }, { opacity: 0 }], 220, 'ease')
      const parts = next.querySelectorAll('.lv-body, .lv-foot')
      main = run(next, [{ opacity: 1 }, { opacity: 1 }], 420)
      for (const part of parts) run(part, [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], 420)
    } else {
      main = run(next, [{ opacity: 0 }, { opacity: 1 }], { calm: 120, tab: 160, fade: 320, lock: 700 }[kind], 'ease')
    }
    main.finished.then(() => {
      for (const animation of running) animation.cancel() // what they left is what the page looks like without them
      done()
    }, () => {}) // another move took over
  }, [id])

  const layers = [...(shown.leaving && shown.leaving.id !== id ? [shown.leaving] : []), { id, node: children }]
  return (
    <div className="lv-stage" ref={box}>
      {layers.map((layer) => <div className="lv-layer" key={layer.id} data-id={layer.id} tabIndex={-1} inert={layer.id !== id}>{layer.node}</div>)}
    </div>
  )
}
