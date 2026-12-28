import { createContext, useContext, type ComponentType, type MouseEvent, type ReactNode } from 'react'

export type Page = '/' | '/natta' | '/garden' | '/lamming' | '/kameraet' | '/varsler' | '/folk' | '/se-en-natt'
/** The pages the example's screens never lead to. */
export type InnerPage = '/merkinger' | '/tall' | '/kamera' | '/kamera/pc'
export type WayProps = { to: Page; className?: string; children: ReactNode; onClick?: (event: MouseEvent<HTMLElement>) => void; 'aria-current'?: 'page' }

/** What a link to a page is made of. The app has its router's link here, and the example a step in its story, so its screens can't leave it. */
export const Ways = createContext<ComponentType<WayProps>>(({ to, ...rest }) => <a href={to} {...rest} />)

/** A link to another page. The screens use this one, and don't know whether they are the real app or the example. */
export function Way({ to, ...rest }: Omit<WayProps, 'to'> & { to: Page | InnerPage }) {
  const Link = useContext(Ways)
  return <Link to={to as Page} {...rest} />
}
