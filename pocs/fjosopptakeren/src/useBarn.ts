import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newest, newestAndHours, type Hours } from './api'
import { LIMIT } from './times'
import { useNewest } from './useNewest'

/**
 * The newest picture, and the gaps in the last eight hours. These come with the first answer, with the first one after the
 * phone is taken up again, and with the first one after a gap, so «Fjøset» asks no more often for them.
 */
export function useBarn() {
  const wanted = useRef(true)
  const [hours, setHours] = useState<Hours>()

  const ask = useCallback(async (options: { signal: AbortSignal }) => {
    if (!wanted.current) return newest(options)
    const told = await newestAndHours(options)
    if (told.hours && told.picture) { // before the first picture there are none, and the ones from then would say that all is seen
      wanted.current = false
      setHours(told.hours)
    }
    return told
  }, [])

  // Before the one in useNewest, which asks when the phone is taken up.
  useEffect(() => {
    const wake = () => { if (!document.hidden) wanted.current = true }
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  const seen = useNewest(ask)
  const at = seen.picture?.receivedAt
  const last = useRef(at)
  useEffect(() => {
    if (at && last.current && at - last.current > LIMIT) wanted.current = true
    last.current = at
  }, [at])

  /** The gap going on is measured by the picture on the screen, so it and the number say the same. */
  const goingFrom = at && seen.age >= LIMIT ? at : undefined
  const gaps = useMemo(() => [...(hours?.gaps.filter(({ to }) => to !== null) ?? []), ...(goingFrom ? [{ from: goingFrom, to: null }] : [])], [hours, goingFrom])
  return { ...seen, hours: hours && { first: hours.first, gaps } }
}
