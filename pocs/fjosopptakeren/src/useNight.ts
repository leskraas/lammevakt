import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { day } from './api'
import { PATIENCE } from './times'

/**
 * The last day, asked for when Natta is on the screen (`shown`) without one, and each time after that the phone is
 * taken up again, also while one of its ten minutes is open, so that going back asks for nothing. Never while the farmer
 * looks. `silent`: the last question got no answer. A day that came stays until a newer one takes its place.
 */
export function useNight(shown: boolean) {
  const [seen, setSeen] = useState<Awaited<ReturnType<typeof day>>>()
  const [silent, setSilent] = useState(false)
  const question = useRef<AbortController>(undefined) // the last one, also when it is over: until the first one no day is wanted

  /** Asks now, and gives up the question on its way: it may have fallen asleep with the phone. */
  async function ask() {
    question.current?.abort()
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    try {
      const said = await day({ signal: mine.signal })
      if (question.current !== mine) return
      setSeen(said)
      setSilent(false)
    } catch {
      if (question.current === mine) setSilent(true)
    } finally {
      clearTimeout(limit)
    }
  }

  useEffect(() => {
    function wake() {
      if (document.hidden || !question.current) return // ten minutes opened by their address: no day is wanted yet
      setSilent(false) // what it said before the phone slept is no longer known
      ask()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      question.current?.abort()
      question.current = undefined
    }
  }, [])

  // Before the screen is drawn, so it does not show that an earlier question got no answer.
  useLayoutEffect(() => {
    if (!shown || seen) return
    setSilent(false)
    ask()
  }, [shown])

  return { seen, silent, ask }
}

/** How many hours of pictures «Alle bildene» shows at first, and how many more each tap brings. */
export const HOURS = 4
/** The ten minutes that were opened from there, and where on the screen they stood. */
export type Opened = { ten: string; top?: number }
/** What the pages of the night share: the day's pictures and gaps, and where the farmer was in «Alle bildene». */
type Shared = ReturnType<typeof useNight> & {
  hours: number
  setHours: (hours: number) => void
  last: RefObject<Opened | undefined>
  opened: (tapped: { picture: { receivedAt: number }; top?: number } | undefined, ten: string) => void
}
export const NightPages = createContext<Shared | undefined>(undefined)
export const useNightPages = () => useContext(NightPages)!
