import { useEffect, useState } from 'react'
import { areAlertsOn } from './alerts'

/** Whether this phone gets alerts, read again each time it is taken up. Undefined until it has said. A browser without web push gets none. */
export function useAlertsOn() {
  const [on, setOn] = useState<boolean>()
  useEffect(() => {
    let isHere = true
    const read = () => document.hidden || void areAlertsOn().catch(() => false).then((now) => { if (isHere) setOn(now) })
    read()
    document.addEventListener('visibilitychange', read)
    return () => {
      isHere = false
      document.removeEventListener('visibilitychange', read)
    }
  }, [])
  return on
}
