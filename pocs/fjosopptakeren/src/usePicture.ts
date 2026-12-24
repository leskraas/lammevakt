import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Picture } from './api'
import { drawable, fetchPicture, giveUp } from './held'

/** How long the finger rests in a drag before the picture under it is fetched. */
const REST = 120
/** How long a picture may take before the page says that it can't be fetched. Longer than for a list: at 200 kbit/s a picture of 350 kB takes 14 seconds. */
const PICTURE_PATIENCE = 20_000

type Drawn = { picture: Picture; image: HTMLImageElement }

/**
 * The picture that can be drawn for the one wanted: itself, or until it is here the last one shown, which is then `old`.
 * `near` are fetched when the wanted one has come. `dragged`: the finger may be on its way past it.
 */
export function usePicture(wanted: Picture | undefined, near: Picture[], dragged: boolean) {
  const [settled, setSettled] = useState<{ id: string; failed: boolean }>() // the last one that came or did not
  const last = useRef<Drawn>(undefined)
  const waitedFor = useRef<string>(undefined)

  const image = wanted && drawable(wanted.id)
  const drawn = image ? { picture: wanted, image } : wanted && last.current
  const failed = !image && !!settled?.failed && settled.id === wanted?.id

  /** Settles when the picture is here or counts as failed. One that comes after that is still shown. */
  const bring = (id: string) => new Promise<void>((done) => {
    const late = setTimeout(() => settle(true), PICTURE_PATIENCE)
    function settle(failed: boolean) {
      clearTimeout(late)
      if (waitedFor.current === id) setSettled({ id, failed })
      done()
    }
    fetchPicture(id).then(() => settle(false), () => settle(true))
  })

  useLayoutEffect(() => {
    if (image) last.current = drawn
  })

  useEffect(() => {
    if (!wanted) return
    waitedFor.current = wanted.id
    const rested = setTimeout(async () => {
      await bring(wanted.id)
      if (waitedFor.current !== wanted.id) return
      for (const { id } of near) fetchPicture(id).catch(() => {}) // it is tried again when it is wanted
    }, dragged ? REST : 0)
    return () => {
      clearTimeout(rested)
      waitedFor.current = undefined
    }
  }, [wanted?.id, near.map(({ id }) => id).join()])

  return {
    drawn, failed, old: !!wanted && !image,
    async retry() {
      if (!wanted) return
      giveUp(wanted.id)
      await bring(wanted.id)
    },
  }
}
