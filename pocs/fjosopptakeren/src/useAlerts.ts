import { useEffect, useState } from 'react'
import { areAlertsOn } from './alerts'

/** Whether this phone gets alerts, read again each time it is taken up. `on` is undefined until it has been read. */
export function useAlerts() {
  const [on, setOn] = useState<boolean>()
  const [device, setDevice] = useState<'telefonen' | 'PC-en'>('telefonen')
  useEffect(() => {
    const read = () => void (document.hidden || areAlertsOn().catch(() => false).then(setOn)) // a browser without web push has none on
    if (matchMedia('(pointer: fine)').matches) setDevice('PC-en')
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  return { on, device }
}
