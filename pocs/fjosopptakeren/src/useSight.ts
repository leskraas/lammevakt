import { useEffect, useState } from 'react'
import { look, type Sight } from './api'

/** The server waits 5 seconds for the picture and 10 for Claude. This is for a phone that loses its link. */
const SIGHT_PATIENCE = 20_000

/**
 * Asks once what Claude sees in the picture with this id. `sight`: the answer about that very picture, or null without one.
 * `reject`: the farmer says that it is wrong. Then he looks for himself, and nothing more is asked while the page is open:
 * the camera's next picture is only seconds away, and would take the words from him.
 */
export function useSight(id: string | undefined) {
  const [answered, setAnswered] = useState<{ id: string; sight: Sight | null }>()
  const [isRejected, setIsRejected] = useState(false)

  useEffect(() => {
    if (!id || isRejected) return
    let left = false
    look({ data: id, signal: AbortSignal.timeout(SIGHT_PATIENCE) }).catch(() => null).then((sight) => left || setAnswered({ id, sight }))
    return () => void (left = true)
  }, [id])

  const own = answered && answered.id === id ? answered : undefined
  return { isLooking: !!id && !own && !isRejected, sight: isRejected ? null : (own?.sight ?? null), isRejected, reject: () => setIsRejected(true) }
}
