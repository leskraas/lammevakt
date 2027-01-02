import { useEffect, useRef, useState } from 'react'
import { useChanges } from './lambings'

/** As long as the database may take to wake. */
const PATIENCE = 12_000

/**
 * What the app answers about the lambings: asked when the page is opened, when the phone is taken up again, and when a lambing has changed. The last
 * answer stands until the next. `isSilent`: no answer, and nothing to show. `now`: the app's clock, which goes on between the answers.
 */
export function useAsked<Answer extends { now?: number }>(ask: (options: { signal: AbortSignal }) => Promise<Answer>, about?: number) {
  const changes = useChanges()
  const [said, setSaid] = useState<{ about?: number; answer?: Answer; isSilent: boolean }>({ about, isSilent: false })
  const [now, setNow] = useState(0)
  const ahead = useRef(0), last = useRef<AbortController>(null)

  async function again() {
    last.current?.abort()
    const mine = (last.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    const answer = await ask({ signal: mine.signal }).catch(() => undefined)
    clearTimeout(limit)
    if (mine !== last.current) return
    if (answer?.now) ahead.current = answer.now - Date.now()
    setNow(Date.now() + ahead.current)
    setSaid((before) => ({ about, answer: answer ?? (before.about === about ? before.answer : undefined), isSilent: !answer }))
  }
  useEffect(() => { again() }, [changes, about])
  useEffect(() => {
    const wake = () => { if (!document.hidden) again() }
    const ticks = setInterval(() => setNow(Date.now() + ahead.current), 1_000)
    document.addEventListener('visibilitychange', wake)
    return () => {
      last.current?.abort()
      last.current = null
      clearInterval(ticks)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [about])
  const mine = said.about === about ? said : { answer: undefined, isSilent: false }
  return { answer: mine.answer, isSilent: mine.isSilent && !mine.answer, now, again, clock: () => Date.now() + ahead.current }
}
