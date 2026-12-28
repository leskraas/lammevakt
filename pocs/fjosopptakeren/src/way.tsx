import { createContext, useContext, type ComponentType, type MouseEventHandler, type ReactNode } from 'react'

export type Page = '/' | '/natta' | '/garden' | '/lamming' | '/kameraet' | '/varsler' | '/folk' | '/folk/inviter' | '/folk/pc' | '/se-en-natt' | '/merkinger' | '/tall' | '/kamera'
export type WayProps = { to: Page; className?: string; children: ReactNode; onClick?: MouseEventHandler; 'aria-current'?: 'page' }

/** What a link to a page is made of. The example puts a step in its story here, so its screens can't leave it. */
export const Ways = createContext<ComponentType<WayProps>>(({ to, ...rest }) => <a href={to} {...rest} />)

/** A link to another page. The screens use this one, and don't know whether they are the real app or the example. */
export function Way(props: WayProps) {
  const Link = useContext(Ways)
  return <Link {...props} />
}
