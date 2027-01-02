import { createContext, useContext, useEffect, useRef, type MouseEventHandler, type ReactNode } from 'react'
import { barn, chevronLeft, lambTab, moon, people } from './icon'
import { Way, type Page } from './way'

/** One muted line at the bottom of every page of the example: what Lammevakt can't do yet. */
export const FootNote = createContext<string | undefined>(undefined)

const TABS = [['/', 'Fjøset', barn], ['/natta', 'Natta', moon], ['/fodsler', 'Fødsler', lambTab], ['/garden', 'Gården', people]] as const

type Back = {
  to: Page
  label: string
  /** Goes back another way than by the link. */
  onGo?: MouseEventHandler
}
const GoBack = ({ to, label, onGo }: Back) => <Way className="lv-word lv-goback" to={to} onClick={onGo}>{chevronLeft}{label}</Way>

/** What scrolls on the page this stands on: the middle, or with large text the whole page. */
export function scrollerOf(element: Element) {
  const middle = element.closest('.lv-main-part')!
  return getComputedStyle(middle).overflowY === 'visible' ? middle.closest('.lv-page')! : middle
}

/** What scrolls can have the focus only while there is more than it shows: then the arrow keys scroll it, also with nothing in it to stop at. On a phone on its side that is the column beside the picture. */
function useScrolledByKeys() {
  const middle = useRef<HTMLElement>(null)
  const look = () => {
    for (const part of [middle.current, middle.current?.querySelector<HTMLElement>('.lv-body')]) {
      if (part && getComputedStyle(part).overflowY !== 'visible' && part.scrollHeight > part.clientHeight) part.tabIndex = 0
      else part?.removeAttribute('tabindex')
    }
  }
  useEffect(look) // what stands in it may have changed
  useEffect(() => {
    addEventListener('resize', look)
    return () => removeEventListener('resize', look)
  }, [])
  return middle
}

type Props = {
  /** Missing when the page has its heading among its own words. */
  title?: string
  /** The page it came from. Then the title is for a screen reader. */
  back?: Back
  right?: ReactNode
  /** The picture whose blurred copy lies behind the page. */
  behind?: string
  /** It is of an old picture. */
  dim?: boolean
  /** Northern light behind the header and the picture: a lambing is under way. */
  light?: boolean
  tab?: Page
  /** What stays at the bottom: the strip and the marks. */
  foot?: ReactNode
  className?: string
  children: ReactNode
}

/** Every page: header, what scrolls, what stays at the bottom, and the tabs. */
export function Frame({ title, back, right, behind, dim, light, tab, foot, className = '', children }: Props) {
  const note = useContext(FootNote)
  return (
    <div className={`lv-page ${className}`}>
      {behind && <div className={dim ? 'lv-behind lv-old' : 'lv-behind'} aria-hidden="true"><img src={behind} alt="" /></div>}
      {light && <div className="lv-light" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
      <header className="lv-head">
        {back && <GoBack {...back} />}
        {title && <h1 className={back ? 'heard' : 'lv-h1'} tabIndex={-1}>{title}</h1>}
        {right}
      </header>
      <main className="lv-main-part" ref={useScrolledByKeys()}>{children}</main>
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
