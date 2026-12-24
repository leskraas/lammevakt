import { useEffect, useState } from 'react'
import { look, type Picture, type Sight } from './api'

/** The server waits 5 seconds for the picture and 10 for Claude. This is for a phone that loses its link. */
const SIGHT_PATIENCE = 20_000
/** The camera sends every 5 to 15 seconds and Claude can take 10, so the words may be about a picture before the one on the screen, but not from longer before it than this. */
const MAY_LAG = 30_000

/**
 * Asks once what Claude sees in each picture it is given. `sight`: the newest answer, which stays until the one about
 * the next picture is here, or null without one. `reject`: the farmer says that it is wrong. Then he looks for himself,
 * and nothing more is asked while the page is open: the camera's next picture is only seconds away, and would take the
 * words from him.
 */
export function useSight(picture: Picture | undefined) {
  const [answered, setAnswered] = useState<{ about: Picture; sight: Sight | null }>()
  const [isRejected, setIsRejected] = useState(false)

  useEffect(() => {
    if (!picture || isRejected) return
    look({ data: picture.id, signal: AbortSignal.timeout(SIGHT_PATIENCE) }).catch(() => null).then((sight) =>
      setAnswered((last) => (last && last.about.receivedAt > picture.receivedAt ? last : { about: picture, sight })))
  }, [picture?.id])

  const counts = picture && answered && !isRejected && picture.receivedAt - answered.about.receivedAt <= MAY_LAG
  const sight = counts ? answered.sight : null
  return { isLooking: !!picture && !sight && answered?.about.id !== picture.id && !isRejected, sight, isRejected, reject: () => setIsRejected(true) }
}
