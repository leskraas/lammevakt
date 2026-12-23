import { useEffect, useState } from 'react'
import { newest, pictureUrl, type Picture } from './api'

const ASK_EVERY = 5_000
const RECENT = 12_000
/** Long enough for a big picture on a weak link: a download given up starts from nothing again. */
const DOWNLOAD_LIMIT = 60_000

type Seen = {
  picture: Picture | null
  /** The picture's age by the receiver's clock. */
  age: number
  /** The receiver answered a moment ago, and its picture is not the first one still on its way, so the page may say what it knows. */
  recent: boolean
}

/** Asks for the newest picture for as long as the page is open. */
export function useNewest() {
  const [seen, setSeen] = useState<Seen>({ picture: null, age: 0, recent: false })

  useEffect(() => {
    // The phone's clock only measures how long ago something happened here. It goes on while the phone sleeps, unlike performance.now().
    let picture: Picture | null = null // the one on the screen
    let found: Picture | null = null // the newest the receiver has told about
    let download: HTMLImageElement | undefined
    let ahead = 0 // the receiver's clock minus the phone's
    let answered = -Infinity
    let question: AbortController | undefined
    let next: ReturnType<typeof setTimeout>

    function look() {
      const now = Date.now()
      const recent = Math.abs(now - answered) < RECENT // a clock set back is no answer either
      setSeen({ picture, age: picture ? now + ahead - picture.receivedAt : 0, recent: recent && (picture !== null || found === null) })
    }

    /** Asks now, and again in 5 seconds. A question not answered by then is given up. */
    async function ask() {
      clearTimeout(next)
      next = setTimeout(ask, ASK_EVERY)
      question?.abort()
      const { signal } = (question = new AbortController())
      const asked = Date.now()
      try {
        const answer = await newest({ signal })
        if (signal.aborted) return
        answered = Date.now()
        // The receiver said `now`, in whole seconds, at some moment between the two. What fits already stays, so the age does not jump.
        ahead = Math.min(Math.max(ahead, answer.now - answered), answer.now + 1_000 - asked)
        found = answer.picture
        if (!found || found.id === picture?.id) picture = found
        look()
        fetchFound()
      } catch {} // the next question may get an answer
    }

    /**
     * Shows the newest picture once it can be drawn at once, so its time never stands under an empty box or another picture.
     * One download at a time, and the questions go on meanwhile: on a slow link each picture still gets through.
     */
    async function fetchFound() {
      if (download || !found || found.id === picture?.id) return
      const fetched = found
      const image = (download = new Image())
      let limit: ReturnType<typeof setTimeout> | undefined
      try {
        image.src = pictureUrl(fetched.id)
        await Promise.race([image.decode(), new Promise((_, reject) => (limit = setTimeout(reject, DOWNLOAD_LIMIT)))])
        picture = fetched
      } catch {
        image.src = '' // stops a download that stalled; the next question starts it again
      }
      clearTimeout(limit)
      download = undefined
      if (picture !== fetched) return
      look()
      fetchFound() // the camera may have sent another meanwhile
    }

    function wake() {
      if (document.hidden) return
      look()
      ask()
    }

    ask()
    const clock = setInterval(look, 250)
    document.addEventListener('visibilitychange', wake)
    return () => {
      question?.abort()
      if (download) download.src = ''
      clearTimeout(next)
      clearInterval(clock)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  return seen
}
