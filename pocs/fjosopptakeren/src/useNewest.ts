import { useEffect, useState } from 'react'
import { newest, pictureUrl, type Picture } from './api'

const ASK_EVERY = 5_000
const RECENT = 12_000

type Seen = {
  picture: Picture | null
  /** The picture's age by the receiver's clock. */
  age: number
  /** The receiver answered a moment ago, so the page may say what it knows. */
  recent: boolean
}

/** Asks for the newest picture for as long as the page is open. */
export function useNewest() {
  const [seen, setSeen] = useState<Seen>({ picture: null, age: 0, recent: false })

  useEffect(() => {
    // The phone's clock only measures how long ago something happened here. It goes on while the phone sleeps, unlike performance.now().
    let picture: Picture | null = null
    let ahead = 0 // the receiver's clock minus the phone's
    let answered = -Infinity
    let question: AbortController | undefined
    let next: ReturnType<typeof setTimeout>

    function look() {
      const now = Date.now()
      setSeen({ picture, age: picture ? now + ahead - picture.receivedAt : 0, recent: now - answered < RECENT })
    }

    /** Asks now, and again in 5 seconds. A question not answered by then is given up, the picture's download included. */
    async function ask() {
      clearTimeout(next)
      next = setTimeout(ask, ASK_EVERY)
      question?.abort()
      const { signal } = (question = new AbortController())
      const asked = Date.now()
      try {
        const found = await newest({ signal })
        if (found.picture && found.picture.id !== picture?.id) await drawable(found.picture.id, signal)
        if (signal.aborted) return
        picture = found.picture
        // The receiver tells whole seconds, so a small difference is no news and would make the age jump.
        if (Math.abs(found.now - asked - ahead) > 1_500) ahead = found.now - asked
        answered = Date.now()
        look()
      } catch {} // the next question may get an answer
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
      clearTimeout(next)
      clearInterval(clock)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  return seen
}

/** Resolves when the picture can be drawn at once, so its time never stands under an empty box or another picture. */
async function drawable(id: string, signal: AbortSignal) {
  const image = Object.assign(new Image(), { src: pictureUrl(id) })
  signal.addEventListener('abort', () => (image.src = '')) // stops the download
  await image.decode()
}
