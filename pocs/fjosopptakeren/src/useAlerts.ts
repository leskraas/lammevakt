import { useEffect, useState } from 'react'
import { areAlertsOn, hindrance, lastShown, onChange, thisDevice, type Hindrance, type Shown } from './alerts'

type Read = {
  on: boolean
  /** Why this phone can't turn them on. */
  hindrance?: Hindrance
  /** The last alert about a gap, and the last test, that this phone has shown. */
  gap?: Shown
  test?: Shown
}

/** Whether this phone gets alerts, and the last ones it got. Read again when that changes, and each time the phone is taken up. `on` is undefined until it has been read. */
export function useAlerts() {
  const [read, setRead] = useState<Partial<Read>>({})
  const [device, setDevice] = useState<ReturnType<typeof thisDevice>>('telefonen')
  useEffect(() => {
    let newest = 0
    async function look() {
      if (document.hidden) return
      const mine = ++newest
      const [on, gap, test] = await Promise.all([areAlertsOn().catch(() => false), lastShown('gap'), lastShown('test')]) // a browser without web push has none on
      if (mine === newest) setRead({ on, gap, test, hindrance: hindrance() })
    }
    setDevice(thisDevice())
    look()
    const stop = onChange(look)
    document.addEventListener('visibilitychange', look)
    return () => {
      newest = -1
      stop()
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return { ...read, device }
}
