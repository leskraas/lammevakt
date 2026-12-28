import { Link, useLocation } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { Glow } from './EdgeLight'
import { UnsavedStrip } from './Frame'
import { MarkStrip, SaidOfMarks } from './MarkStrip'
import { visited } from './moves'
import { Ways, type WayProps } from './way'

/** The tabs say themselves which one is open, so a link counts as open only at its exact address. */
const RouterLink = ({ to, ...rest }: WayProps) => <Link to={to as string} activeOptions={{ exact: true }} {...rest} />

const unsaved = <MarkStrip onlyUnsaved />

/** What every page of the app stands in: its links, the light round the screen, and the marks that wait, which follow the farmer. */
export function App({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  useEffect(() => visited(pathname), [pathname])
  return (
    <Ways.Provider value={RouterLink}>
      <UnsavedStrip.Provider value={unsaved}>
        <div className="lv-app">
          {children}
          <SaidOfMarks />
          <Glow />
        </div>
      </UnsavedStrip.Provider>
    </Ways.Provider>
  )
}
