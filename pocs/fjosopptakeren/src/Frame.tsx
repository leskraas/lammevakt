import { createContext, useContext, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { barn, chevronLeft, moon, people } from './icon'
import { Way, type InnerPage, type Page } from './way'

/** One muted line right above the tabs, on every page: that this is a trial, or an example. */
export const FootNote = createContext<string | undefined>(undefined)
/** The marks that wait to be stored. They follow the farmer to every page. */
export const UnsavedStrip = createContext<ReactNode>(undefined)

const TABS = [['/', 'Fjøset', barn], ['/natta', 'Natta', moon], ['/garden', 'Gården', people]] as const

type Props = {
  /** Missing when the page has its own big heading. */
  title?: string
  /** The page it came from. Then the title is for a screen reader, and the page has its own words. */
  back?: { to: Page | InnerPage; label: string; onClick?: (event: MouseEvent<HTMLElement>) => void }
  right?: ReactNode
  /** The picture whose blurred copy lies behind the page: its address, or the element that already holds it. */
  behind?: string | HTMLImageElement
  /** Northern light behind the header and the picture: a lambing is under way. */
  light?: boolean
  tab?: Page
  /** What stays at the bottom: the strip and the marks. */
  foot?: ReactNode
  /** The page has the strip of the marks in its `foot`. */
  hasStrip?: boolean
  className?: string
  children: ReactNode
}

/** Every page: header, what scrolls, what stays at the bottom, and the tabs. */
export function Frame({ title, back, right, behind, light, tab, foot, hasStrip, className = '', children }: Props) {
  const note = useContext(FootNote)
  const unsaved = useContext(UnsavedStrip)
  return (
    <div className={`lv-page ${className}`}>
      {behind && <div className="lv-behind" aria-hidden="true">{typeof behind === 'string' ? <img src={behind} alt="" decoding="sync" /> : <Copy of={behind} />}</div>}
      {light && <div className="lv-light" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
      <header className="lv-head">
        {back && <Way className="lv-word lv-goback" to={back.to} onClick={back.onClick}>{chevronLeft}{back.label}</Way>}
        {title && <h1 className={back ? 'heard' : 'lv-h1'} tabIndex={-1}>{title}</h1>}
        {right}
      </header>
      <main className="lv-main-part">{children}</main>
      {(foot || (unsaved && !hasStrip)) && <div className="lv-foot">{!hasStrip && unsaved}{foot}</div>}
      {note && <p className="lv-note">{note}</p>}
      {tab && (
        <nav className="lv-tabs" aria-label="Sider">
          {TABS.map(([to, name, mark]) => <Way key={to} to={to} aria-current={to === tab ? 'page' : undefined}>{mark}{name}</Way>)}
        </nav>
      )}
    </div>
  )
}

/** The page's heading takes the focus when what had it goes away. */
export const toTitle = () => document.querySelector('h1')?.focus({ preventScroll: true })

/** A small copy drawn from the element itself: an `<img>` with its address could download the picture once more. */
function Copy({ of }: { of: HTMLImageElement }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => canvas.current!.getContext('2d')!.drawImage(of, 0, 0, canvas.current!.width, canvas.current!.height), [of])
  return <canvas ref={canvas} width="96" height="54" />
}
