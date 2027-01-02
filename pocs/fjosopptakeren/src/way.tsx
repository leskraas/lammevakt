import { createContext, useContext, type ComponentType, type MouseEventHandler, type ReactNode } from 'react'

export type Page = '/' | '/natta' | `/natta/${string}` | '/natta/bilder' | '/natta/film' | '/garden' | `/lamming/${number}` | '/kameraet' | '/varsler' | '/varsler/lam' | '/folk' | '/folk/inviter' | '/folk/pc' | '/se-en-natt' | '/fodsler' | `/fodsel/${number}` | `/fodsel/${number}/${number}` | `/merkinger/${number}` | '/klar' | '/sesongen' | '/sesongen#fodsler' | '/merkinger' | '/tall' | '/kamera'
export type WayProps = { to: Page; className?: string; children: ReactNode; onClick?: MouseEventHandler; 'aria-current'?: 'page' }

/** What a link to a page is made of: the router's own in the app, and a plain one where there is no router. */
export const Ways = createContext<ComponentType<WayProps>>(({ to, ...rest }) => <a href={to} {...rest} />)

/** A link to another page. The screens use this one, and know no router. */
export function Way(props: WayProps) {
  const Link = useContext(Ways)
  return <Link {...props} />
}
