import { useEffect, useRef, useState } from 'react'
import { PATIENCE } from './times'

type Options = {
  /** How long an answer may take. */
  patience?: number
  /** Asks again when the phone is taken up. */
  onWake?: boolean
  /** Asks again each time this many milliseconds have passed. */
  every?: number
}

/** `answer`: the last one, which an unanswered question takes away, so that old words never stand as new. `silent`: the last question got none. */
type Said<T> = { answer?: T; silent: boolean }

/** Asks when the page opens. `ask` asks at once, and gives up the question on its way, so that they never pile up on a slow line. */
export function useAnswer<T>(question: (signal: AbortSignal) => Promise<T>, { patience = PATIENCE, onWake, every }: Options = {}) {
  const [said, setSaid] = useState<Said<T>>({ silent: false })
  const asked = useRef<AbortController>(null) // the last one

  async function ask() {
    asked.current?.abort()
    const mine = (asked.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), patience)
    const next: Said<T> = await question(mine.signal).then((answer) => ({ answer, silent: false }), () => ({ silent: true }))
    clearTimeout(limit)
    if (mine === asked.current) setSaid(next)
  }

  useEffect(() => {
    ask()
    function wake() {
      if (document.hidden) return
      setSaid((was) => (was.silent ? { silent: false } : was)) // that no answer came before the phone slept says nothing about now
      ask()
    }
    const timer = every && setInterval(() => document.hidden || ask(), every)
    if (onWake) document.addEventListener('visibilitychange', wake)
    return () => {
      asked.current?.abort()
      asked.current = null
      clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  return { ...said, ask }
}
