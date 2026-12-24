import { useLayoutEffect, useRef, useState } from 'react'
import { tenMinutes, type Picture, type Ten } from './api'
import { PATIENCE, tenOf } from './times'

/** `list` is missing until it comes. `silent`: it did not come, and stays until a new try has brought it. */
type Open = { ten: string; picture?: Picture; now?: number; list?: Ten; silent?: boolean }

/** Where the picture stands among those in its ten minutes, or -1. By the id, never the time: two pictures can have the same. */
const placeOf = ({ list, picture }: Open) => (list ? list.pictures.findIndex(({ id }) => id === picture?.id) : -1)

/** Where `by` steps from the picture shown lead. `beyond`: the one past the end, `past` more steps after it. Neither when there are no more. */
function leadsTo(open: Open, by: number): { inside?: Picture; beyond?: Picture | null; past: number } {
  const { pictures, before, after } = open.list!
  const to = pictures.length ? placeOf(open) + by : by < 0 ? by : by - 1 // ten minutes without pictures have none to step from
  if (to < 0) return { beyond: before, past: to + 1 }
  return pictures[to] ? { inside: pictures[to], past: 0 } : { beyond: after, past: to - pictures.length }
}

/**
 * The ten minutes on the page and the picture shown, from the ones in the address and on into the next.
 * `goneOn` is told when they become others, so that the address can follow. `place` is where the address stands in the
 * history: it stays when the address follows, and is another when the farmer has jumped to other ten minutes.
 */
export function useTen(address: string, place: number, tapped: { picture: Picture; now: number } | undefined, goneOn: (ten: string) => void) {
  const [open, setOpen] = useState<Open>({ ten: address })
  const latest = useRef(open) // a tap can come before the last one is drawn
  const kept = useRef(0) // steps to take when the list comes, forward or, below 0, back
  const question = useRef<AbortController>(undefined) // the last one
  const over = useRef(new Map<string, Ten>()) // the lists that can't grow, since a picture has come after them
  const openedAt = useRef<number>(undefined)
  const again = useRef(async () => {}) // asks for the list that did not come

  function change(to: Open) {
    latest.current = to
    setOpen(to)
  }

  /** Opens other ten minutes. `choose` finds the picture to show, and `then` more steps are taken from it. */
  async function ask(asked: Open, choose: (pictures: Picture[]) => Picture | undefined, then = 0) {
    question.current?.abort()
    const mine = (question.current = new AbortController())
    kept.current = then
    const known = over.current.get(asked.ten)
    if (known) return arrive(known)
    change(asked)
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    try {
      const list = await tenMinutes({ data: asked.ten, signal: mine.signal })
      if (question.current !== mine) return
      if (list.after) over.current.set(asked.ten, list)
      arrive(list)
    } catch {
      if (question.current !== mine) return
      kept.current = 0
      change({ ...asked, silent: true })
      again.current = () => ask({ ...asked, silent: true }, choose)
    } finally {
      clearTimeout(limit)
    }

    function arrive(list: Ten) {
      change({ ten: asked.ten, now: list.now, list, picture: choose(list.pictures) })
      const by = kept.current
      kept.current = 0
      if (by) step(by)
    }
  }

  /** On to another picture, `by` steps away, past the end of the ten minutes when there are more. */
  function step(by: number) {
    const { list, now, silent } = latest.current
    if (silent) return
    if (!list) return void (kept.current += by)
    const { inside, beyond, past } = leadsTo(latest.current, by)
    if (inside) show(inside)
    else if (beyond) {
      const ten = tenOf(beyond.receivedAt)
      goneOn(ten)
      ask({ ten, picture: beyond, now }, (pictures) => pictures.at(by < 0 ? -1 : 0), past) // the end, not `beyond`: two pictures saved at once can be numbered in the other order
    } else if (list.pictures.length) show(list.pictures.at(by < 0 ? 0 : -1)!)
  }

  const show = (picture: Picture) => change({ ...latest.current, picture })

  /** A button that takes `by` steps. `beyond`: the picture it leads to when that is past the end. Until the list is here the taps are kept, so it looks ready. */
  function button(by: number) {
    const { inside, beyond } = open.list ? leadsTo(open, by) : {}
    return { off: open.silent || !!(open.list && !inside && !beyond), beyond, press: () => step(by) }
  }

  /** The next two pictures and the previous one, also past the ends, where only the first is known. */
  const near = open.list ? [1, 2, -1].flatMap((by) => {
    const { inside, beyond, past } = leadsTo(open, by)
    return inside ?? (past || !beyond ? [] : beyond)
  }) : []

  // Not while rendering: the server does not know what was tapped.
  useLayoutEffect(() => {
    if (place === openedAt.current) return // the address has followed the farmer
    openedAt.current = place
    const first = tapped && tenOf(tapped.picture.receivedAt) === address ? tapped.picture : undefined // not after a reload further on
    ask({ ten: address, picture: first, now: tapped?.now }, (pictures) => pictures.find(({ id }) => id === first?.id) ?? pictures[0])
  }, [address])

  useLayoutEffect(() => () => {
    question.current?.abort()
    question.current = openedAt.current = undefined // a list that comes after the farmer has left moves nothing
  }, [])

  return { ten: open.ten, picture: open.picture, now: open.now, pictures: open.list?.pictures ?? [], at: placeOf(open), near, silent: open.silent, askAgain: () => again.current(), show, back: button(-1), on: button(1) }
}
