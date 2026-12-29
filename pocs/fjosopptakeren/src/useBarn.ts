import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newest, newestAndHours, type Hours } from './api'
import { LIMIT } from './times'
import { useNewest } from './useNewest'

/**
 * The newest picture, and the gaps in the last eight hours. These come with the first answer, with the first one after the
 * phone is taken up again, and when a gap is over, so «Fjøset» asks no more often for them.
 */
export function useBarn() {
  const wanted = useRef(true)
  const last = useRef(0) // when the last picture that was told about came
  const [hours, setHours] = useState<Hours>()

  const ask = useCallback(async (options: { signal: AbortSignal }) => {
    if (!wanted.current) {
      const told = await newest(options)
      const at = told.picture?.receivedAt
      if (!at || at - last.current <= LIMIT) {
        last.current = at ?? 0
        return told
      }
      wanted.current = true // a gap is over, or this is the first picture: the hours must know it before the picture is on the screen
    }
    const told = await newestAndHours(options)
    last.current = told.picture?.receivedAt ?? 0
    setHours(told.hours ?? undefined) // the old ones may lack a gap, and would say that there was none
    wanted.current = !told.hours
    return told
  }, [])

  // Before the one in useNewest, which asks when the phone is taken up.
  useEffect(() => {
    const wake = () => { if (!document.hidden) wanted.current = true }
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  const seen = useNewest(ask)
  /** The gap going on is measured by the picture on the screen, so it and the number say the same. */
  const goingFrom = seen.picture && seen.age >= LIMIT ? seen.picture.receivedAt : undefined
  const gaps = useMemo(() => {
    const over = hours?.gaps.filter(({ to }) => to !== null) ?? []
    return goingFrom && !over.some(({ from }) => from === goingFrom) ? [...over, { from: goingFrom, to: null }] : over // the picture that ended it may still be on its way
  }, [hours, goingFrom])
  return { ...seen, hours: hours && { first: hours.first, gaps } }
}
