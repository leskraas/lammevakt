import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Picture } from './api'
import { drawable, fetchPicture, giveUp, giveUpAllBut, hasFailed } from './held'

/** How long the finger rests in a drag before the picture under it is fetched. */
const REST = 120
/** How long a picture may take before the page says that it can't be fetched. Longer than for a list: at 200 kbit/s a picture of 350 kB takes 14 seconds. */
const PICTURE_PATIENCE = 20_000

type Drawn = { picture: Picture; image: HTMLImageElement }

/** How it goes with the last picture asked for. `late`: not here in time, but still on its way. `again`: the farmer has asked once more. */
type Asked = { id: string; how: 'here' | 'refused' | 'late' | 'again' }

/**
 * The picture that can be drawn for the one wanted: itself, or until it is here the last one shown, which is then `old`.
 * The one wanted has the link to itself. `near` are fetched after it, one at a time. `dragged`: the finger may be on its way past it.
 */
export function usePicture(wanted: Picture | undefined, near: Picture[], dragged: boolean) {
  const [asked, setAsked] = useState<Asked>()
  const last = useRef<Drawn>(undefined)
  const turn = useRef({}) // another for each time a picture is asked for, so that an answer to an earlier one says nothing

  const image = wanted && drawable(wanted.id)
  const drawn = image ? { picture: wanted, image } : wanted && last.current
  const how = asked && asked.id === wanted?.id ? asked.how : undefined
  const failed = !image && !!how && how !== 'here'
  const answered = how === 'here' || how === 'refused'

  /** Settles when the picture is here or counts as failed. One that comes after that is still shown. */
  function bring(id: string) {
    const mine = (turn.current = {})
    return new Promise<void>((done) => {
      function settle(how: Asked['how']) {
        clearTimeout(late)
        if (turn.current === mine) setAsked({ id, how })
        done()
      }
      const late = setTimeout(settle, PICTURE_PATIENCE, 'late')
      fetchPicture(id).then(() => settle('here'), () => settle('refused'))
    })
  }

  useLayoutEffect(() => {
    if (image) last.current = drawn
  })

  useEffect(() => {
    if (!wanted) return
    const rested = setTimeout(() => {
      giveUpAllBut([wanted, ...(drawable(wanted.id) ? near : [])].map(({ id }) => id))
      bring(wanted.id)
    }, dragged ? REST : 0)
    return () => {
      clearTimeout(rested)
      turn.current = {}
    }
  }, [wanted?.id])

  useEffect(() => {
    if (!answered) return
    let left = false
    async function fetchAhead() {
      for (const { id } of near) {
        if (left) return
        if (!hasFailed(id)) await fetchPicture(id).catch(() => {}) // it is tried again when it is wanted
      }
    }
    fetchAhead()
    return () => void (left = true)
  }, [wanted?.id, answered, near.map(({ id }) => id).join()])

  return {
    drawn, failed, old: !!wanted && !image,
    async retry() {
      if (!wanted) return
      setAsked({ id: wanted.id, how: 'again' })
      giveUpAllBut([])
      giveUp(wanted.id) // also one that Natta asked for
      await bring(wanted.id)
    },
  }
}
