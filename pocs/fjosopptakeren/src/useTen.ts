import { useLayoutEffect, useRef, useState } from 'react'
import { tenMinutes, type Picture, type Ten } from './api'
import { tenOf } from './times'

/** `list` is missing until it comes. `silent`: it does not come. */
type Open = { ten: string; picture?: Picture; now?: number; list?: Ten; silent?: boolean }

/**
 * The ten minutes on the page and the picture shown, from the ones in the address and on into the next.
 * `goneOn` is told when they become others, so that the address can follow.
 */
export function useTen(first: string, tapped: { picture: Picture; now: number } | undefined, goneOn: (ten: string) => void) {
  const [open, setOpen] = useState<Open>({ ten: first })
  const latest = useRef(open) // a tap can come before the last one is drawn
  const kept = useRef(0) // steps to take when the list comes, forward or, below 0, back
  const left = useRef(false)

  function change(to: Open) {
    latest.current = to
    setOpen(to)
  }

  async function ask(asked: Open) {
    change(asked)
    try {
      const list = await tenMinutes({ data: asked.ten })
      if (left.current) return
      const { id } = asked.picture ?? {}
      change({ ten: asked.ten, now: list.now, list, picture: list.pictures.find((one) => one.id === id) ?? list.pictures[0] })
      const by = kept.current
      kept.current = 0
      if (by) step(by)
    } catch {
      kept.current = 0
      change({ ...asked, silent: true }) // the count stays empty (#93 has the rest)
    }
  }

  /** On to another picture, `by` steps away, past the end of the ten minutes when there are more. */
  function step(by: number) {
    const { list, picture, now, silent } = latest.current
    if (silent) return
    if (!list) {
      kept.current += by
      return
    }
    const { pictures, before, after } = list
    // By the id, never the time: two pictures can have the same.
    const at = pictures.findIndex(({ id }) => id === picture?.id)
    const to = (pictures.length || by > 0 ? at : 0) + by // ten minutes without pictures have none to step from
    const beyond = to < 0 ? before : after
    if (pictures[to]) show(pictures[to])
    else if (beyond) {
      const ten = tenOf(beyond.receivedAt)
      kept.current = to < 0 ? to + 1 : to - pictures.length
      goneOn(ten)
      ask({ ten, picture: beyond, now })
    } else if (pictures.length) show(to < 0 ? pictures[0] : pictures.at(-1)!)
  }

  const show = (picture: Picture) => change({ ...latest.current, picture })

  // Not while rendering: the server does not know what was tapped.
  useLayoutEffect(() => {
    left.current = false
    const inside = tapped && tenOf(tapped.picture.receivedAt) === first // not after a reload further on
    ask({ ten: first, picture: inside ? tapped.picture : undefined, now: tapped?.now })
    return () => {
      left.current = true
    }
  }, [])

  return { ...open, step, show }
}
