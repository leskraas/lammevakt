import { useEffect, useRef, useState } from 'react'
import { day } from './api'
import { PATIENCE } from './times'

/**
 * The last day, asked for when the page is opened and each time the phone is taken up again, never while the farmer
 * looks. `silent`: the last question got no answer. A day that came stays until a newer one takes its place.
 */
export function useNight() {
  const [seen, setSeen] = useState<Awaited<ReturnType<typeof day>>>()
  const [silent, setSilent] = useState(false)
  const question = useRef<AbortController>(undefined)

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
      if (document.hidden) return
      setSilent(false) // what it said before the phone slept is no longer known
      ask()
    }
    ask()
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      question.current?.abort()
      question.current = undefined
    }
  }, [])

  return { seen, silent, ask }
}
