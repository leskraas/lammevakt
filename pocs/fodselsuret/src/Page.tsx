import { Link, useRouter } from '@tanstack/react-router'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { Icon } from './Icon'

/** Ms after a change where a tap may be meant for what was there before. */
export const QUIET = 600

/** The pages a back link leads to. */
export type Place = '/' | '/ferdige'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The page a link here was on: the one the phone's own back leads to. */
    from?: Place
  }
}

/** Back to that page as the phone's own back does, or in this page's place when it was opened from another one, or by its address. */
export function useLeave() {
  const { history, navigate } = useRouter()
  return (to: Place) => {
    const { from } = history.location.state
    if (from === to) history.back()
    else void navigate({ to, replace: true, state: { from } })
  }
}

let leftAt = 0 // across the pages: «Ferdige» and «I gang» stand in the same place

const BACK = { '/': 'I gang', '/ferdige': 'Ferdige' }

/** Every page but the list: a way back and a heading, which has the focus when nothing else does. */
export function Page({ back, title, children }: { back: Place; title: string; children: ReactNode }) {
  const leave = useLeave()
  const hasLeft = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // Each time: what had the focus may be gone, and Safari never focuses a tapped button.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) heading.current!.focus({ preventScroll: true })
  })

  return (
    <main className="page">
      <header className="lv-top">
        <Link
          to={back} className="lv-btn lv-bare lv-back"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            // A second tap would go back once more, past the page it leads to or out of the app.
            if (hasLeft.current || Date.now() - leftAt < QUIET) return
            hasLeft.current = true
            leftAt = Date.now()
            leave(back)
          }}
        >
          <Icon d="M15 5l-7 7 7 7" />{BACK[back]}
        </Link>
      </header>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
    </main>
  )
}
