import { createContext, useContext, type ReactNode } from 'react'
import { barn, chevronLeft, moon, people } from './icon'
import { Way, type Page } from './way'

/** One muted line right above the tabs, on every page: that this is a trial, or an example. */
export const FootNote = createContext<string | undefined>(undefined)

const TABS = [['/', 'Fjøset', barn], ['/natta', 'Natta', moon], ['/garden', 'Gården', people]] as const

type Props = {
  title: string
  /** The page it came from. Then the title is for a screen reader, and the page has its own words. */
  back?: { to: Page; label: string }
  right?: ReactNode
  /** The picture whose blurred copy lies behind the page. */
  behind?: string
  /** Northern light behind the header and the picture: a lambing is under way. */
  light?: boolean
  tab?: Page
  /** What stays at the bottom: the strip and the marks. */
  foot?: ReactNode
  className?: string
  children: ReactNode
}

/** Every page: header, what scrolls, what stays at the bottom, and the tabs. */
export function Frame({ title, back, right, behind, light, tab, foot, className = '', children }: Props) {
  const note = useContext(FootNote)
  return (
    <div className={`lv-page ${className}`}>
      {behind && <div className="lv-behind" aria-hidden="true"><img src={behind} alt="" /></div>}
      {light && <div className="lv-light" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
      <header className="lv-head">
        {back ? <><Way className="lv-word lv-goback" to={back.to}>{chevronLeft}{back.label}</Way><h1 className="heard">{title}</h1></> : <h1 className="lv-h1">{title}</h1>}
        {right}
      </header>
      <main className="lv-main-part">{children}</main>
      {foot && <div className="lv-foot">{foot}</div>}
      {note && <p className="lv-note">{note}</p>}
      {tab && (
        <nav className="lv-tabs" aria-label="Sider">
          {TABS.map(([to, name, mark]) => <Way key={to} to={to} aria-current={to === tab ? 'page' : undefined}>{mark}{name}</Way>)}
        </nav>
      )}
    </div>
  )
}
