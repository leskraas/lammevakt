import { createContext, useContext, useRef, type ComponentType, type MouseEventHandler, type ReactNode, type Ref } from 'react'
import { toTitle, usePassOn } from './usePassOn'

export type Page = '/' | '/natta' | '/garden' | '/lamming' | '/kameraet' | '/varsler' | '/folk' | '/folk/inviter' | '/folk/pc' | '/se-en-natt' | '/merkinger' | '/tall' | '/kamera'
export type WayProps = { to: Page; className?: string; children: ReactNode; onClick?: MouseEventHandler; ref?: Ref<HTMLAnchorElement>; 'aria-current'?: 'page' }

/** What a link to a page is made of: the router's own in the app, and a plain one where there is no router. */
export const Ways = createContext<ComponentType<WayProps>>(({ to, ...rest }) => <a href={to} {...rest} />)

/** A link to another page. The screens use this one, and know no router. */
export function Way(props: WayProps) {
  const Link = useContext(Ways)
  return <Link {...props} />
}

/** One that goes away by itself: the focus then moves on to the heading. Give it a key, or another in its place takes over the element with the focus. */
export function GoingWay(props: WayProps) {
  const link = useRef<HTMLAnchorElement>(null)
  usePassOn(link, toTitle)
  return <Way {...props} ref={link} />
}
