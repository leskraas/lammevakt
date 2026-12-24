import { useEffect, useRef, useState } from 'react'
import { pictureUrl, type Newest, type Picture } from './api'
import { LIMIT, PATIENCE } from './times'

const ASK_EVERY = 5_000
const RECENT = 12_000

/** The receiver's clock minus the phone's, as last heard. It outlives the page, so a tap right after a visit to «Natta» has the receiver's time. */
let ahead = 0

type Shown = Picture & { src: string }

type Seen<T> = {
  picture: Shown | null
  /** The picture's age by the receiver's clock. */
  age: number
  /** What the page may say. Only `waiting`, `seeing` and `blind` rest on a recent answer from the receiver. */
  state:
    | 'fetching' // nothing is known yet, or no longer
    | 'silent' // no answer for longer than our patience
    | 'waiting' // the camera has not sent anything
    | 'seeing'
    | 'blind' // no picture for 10 minutes
  /** How long the receiver has not answered. */
  silentFor: number
  /** The last answer, also when it is old, and whether it is recent. It is here before the picture it tells about. */
  said: T | null
  isRecent: boolean
  /** When the page was opened, by the receiver's clock. */
  openedAt: number
  /** The picture on the screen is the first one after the receiver had none. */
  isFirst: boolean
}

/** Asks `question`, which tells of the newest picture, for as long as the page is open and the phone awake. `ask` asks at once, or joins the question on its way. `now` is the receiver's clock, and the phone's until it has answered. */
export function useNewest<T extends Newest>(asks: (options: { signal: AbortSignal }) => Promise<T>) {
  const [seen, setSeen] = useState<Seen<T>>({ picture: null, age: 0, state: 'fetching', silentFor: 0, said: null, isRecent: false, openedAt: Infinity, isFirst: false })
  const askNow = useRef(async () => {})
  const clockNow = useRef(Date.now)

  useEffect(() => {
    // The phone's clock only measures how long ago something happened here. It goes on while the phone sleeps, unlike performance.now().
    let picture: Shown | null = null // the one on the screen
    let found: Picture | null = null // the newest the receiver has told about
    let said: T | null = null
    let saidAt = -Infinity
    const opened = Date.now()
    let openedAt = Infinity // until the receiver's clock is known
    let hadNone = false
    let first: string | undefined
    let asked = -Infinity
    let answered = -Infinity
    let failingSince: number | null = null // the first question without an answer, or the last byte of a download that stalled
    let question: AbortController | undefined // set until it is answered
    let asking: Promise<void> | undefined // the question and the download it led to
    let download: Promise<void> | undefined
    let stopDownload = () => {}
    let next: ReturnType<typeof setTimeout>

    const isRecent = (at: number) => Math.abs(Date.now() - at) < RECENT // a clock set back is no answer either
    const upToDate = () => found?.id === picture?.id

    function look() {
      const now = Date.now()
      const age = picture ? now + ahead - picture.receivedAt : 0
      // Asleep nobody asks, and then nothing is known about the receiver.
      const silentFor = failingSince !== null && isRecent(asked) ? now - failingSince : 0
      setSeen({ picture, age, state: silentFor >= PATIENCE ? 'silent' : isRecent(answered) ? known(age) : 'fetching', silentFor, said, isRecent: isRecent(saidAt), openedAt, isFirst: !!picture && picture.id === first })
    }

    function known(age: number) {
      if (picture && age < LIMIT) return 'seeing'
      if (!upToDate()) return 'fetching' // a newer picture is on its way, so the old one can't say that the barn is out of sight
      return picture ? 'blind' : 'waiting'
    }

    function fail(since: number) {
      if (isRecent(since)) failingSince ??= since // else the phone slept meanwhile
    }

    function show(shown: Shown | null) {
      if (picture) URL.revokeObjectURL(picture.src)
      picture = shown
      if (hadNone) first ??= shown?.id
    }

    /** Asks now, and again in 5 seconds. A question not answered by then is given up. */
    function ask() {
      clearTimeout(next)
      next = setTimeout(() => document.hidden || ask(), ASK_EVERY) // wake() goes on from there
      if (!isRecent(asked)) {
        failingSince = null
        stopDownload() // it fell asleep with the phone
      } else if (question) fail(asked)
      question?.abort()
      asked = Date.now()
      const mine = answer(asked, (question = new AbortController())).finally(() => {
        if (asking === mine) asking = undefined
      })
      asking = mine
      look()
      return mine
    }

    async function answer(since: number, mine: AbortController) {
      try {
        const answer = await asks({ signal: mine.signal })
        if (question !== mine || !isRecent(since)) return
        question = undefined
        const now = Date.now()
        // The receiver said its `now`, in whole seconds, at some moment between the two. What fits already stays, so the age does not jump.
        ahead = Math.min(Math.max(ahead, answer.now - now), answer.now + 1_000 - since)
        if (!said) openedAt = opened + ahead
        said = answer
        saidAt = now
        hadNone ||= !answer.picture
        found = answer.picture
        if (!found) show(null)
        else if (picture && upToDate()) picture = { ...found, src: picture.src }
        if (upToDate()) failingSince = null
        // A page that knew nothing waits for the picture too, instead of flashing what the old one says.
        if (upToDate() || isRecent(answered)) answered = now
      } catch {
        if (question !== mine) return
        question = undefined
        fail(since)
        return look()
      }
      look()
      await fetchFound(Date.now()) // the answer is something that came, so the picture has its own 5 seconds
    }

    /** One download at a time, and the questions go on meanwhile: on a slow link each picture still gets through. */
    function fetchFound(since: number) {
      if (!found || upToDate()) return
      download ??= fetchPicture(found, since).then((drawn) => {
        download = undefined
        look()
        if (drawn) fetchFound(Date.now()) // the camera may have sent another meanwhile
      })
      return download
    }

    /** Shows the picture once it can be drawn at once, so its time never stands under an empty box or another picture. */
    async function fetchPicture(wanted: Picture, heard: number) {
      const stop = new AbortController()
      stopDownload = () => stop.abort()
      let limit: ReturnType<typeof setTimeout> | undefined
      const wait = () => {
        clearTimeout(limit)
        limit = setTimeout(stopDownload, heard + PATIENCE - Date.now())
      }
      let src = ''
      const failingBefore = failingSince
      let whole = false
      try {
        wait()
        const { ok, body } = await fetch(pictureUrl(wanted.id), { signal: stop.signal })
        if (!ok || !body) throw new Error('No picture')
        const parts: BlobPart[] = []
        const reader = body.getReader()
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          parts.push(part.value)
          heard = Date.now()
          failingSince = null // a picture under way is contact
          wait()
        }
        whole = true
        src = URL.createObjectURL(new Blob(parts, { type: 'image/jpeg' }))
        const image = new Image()
        image.src = src
        const givenUp = new Promise((_, reject) => stop.signal.addEventListener('abort', reject))
        await Promise.race([image.decode(), givenUp])
        show({ ...wanted, src })
        answered = Date.now()
        failingSince = null
        return true
      } catch {
        URL.revokeObjectURL(src)
        // A picture that can't be drawn arrives each time it is tried, and that must not start the count over.
        if (whole && isRecent(heard)) failingSince ??= failingBefore
        fail(heard) // the next question starts it again
        return false
      } finally {
        clearTimeout(limit)
      }
    }

    function wake() {
      if (!document.hidden) ask()
    }

    clockNow.current = () => Date.now() + ahead
    askNow.current = () => asking ?? ask()
    ask()
    const clock = setInterval(look, 250)
    document.addEventListener('visibilitychange', wake)
    return () => {
      question?.abort()
      question = undefined
      stopDownload()
      show(null) // else its bytes stay on the phone until the page is loaded again
      clearTimeout(next)
      clearInterval(clock)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  return { ...seen, ask: () => askNow.current(), now: () => clockNow.current() }
}
