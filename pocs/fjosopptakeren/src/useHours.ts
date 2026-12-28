import { useEffect, useMemo, useRef, useState } from 'react'
import { hours, type Hours, type Newest } from './api'
import type { State } from './parts'
import { LIMIT, PATIENCE } from './times'

const TRY_AGAIN = 30_000
/** So the strip is drawn anew a few times a minute, not four times a second. */
const STEP = 10_000

/**
 * The gaps of the last eight hours, for the strip on «Fjøset». Asked for once, and again only when something can have come
 * between: the pictures are back after a gap, or the phone has slept. The gap that goes on is worked out here, from the
 * newest picture. Until the first answer `gaps` is missing.
 */
export function useHours({ state, picture, age, now }: { state: State; picture: Newest['picture']; age: number; now: number }) {
  const [told, setTold] = useState<Hours>()
  const [isStale, setIsStale] = useState(true)
  const hasContact = state === 'seeing' || state === 'blind'
  const was = useRef(state)

  useEffect(() => {
    if (was.current === 'blind' && state === 'seeing') setIsStale(true)
    if (hasContact) was.current = state
  }, [state])

  useEffect(() => {
    const wake = () => document.hidden || setIsStale(true)
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  useEffect(() => {
    if (!hasContact || !isStale) return
    let question: AbortController | undefined
    let next: ReturnType<typeof setTimeout>
    async function ask() {
      const mine = (question = new AbortController())
      const limit = setTimeout(() => mine.abort(), PATIENCE)
      const answer = await hours({ signal: mine.signal }).catch(() => undefined)
      clearTimeout(limit)
      if (question !== mine) return
      if (answer) {
        setTold(answer)
        setIsStale(false)
      } else next = setTimeout(ask, TRY_AGAIN)
    }
    ask()
    return () => {
      clearTimeout(next)
      question?.abort()
      question = undefined
    }
  }, [hasContact, isStale])

  const last = picture?.receivedAt
  const goesOn = !!picture && age >= LIMIT
  const gaps = useMemo(() => told && last !== undefined ? [
    ...(goesOn ? [{ from: last }] : []),
    ...told.gaps.filter(({ from, to }) => to !== null || from < last).map(({ from, to }) => ({ from, to: to ?? last })), // one that went on then has ended since, or is the one above
  ] : undefined, [told, last, goesOn])
  return { gaps, first: told?.first ?? undefined, now: Math.floor(now / STEP) * STEP }
}
