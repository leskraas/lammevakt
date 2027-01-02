import { useEffect, useRef, useState } from 'react'
import { drawable, fetchPicture, giveUpAllBut } from './held'
import type { Drawn as Found } from './screens/Film'
import { softCopy } from './softCopy'
import { Drawn } from './Through'

/** How many of the film's pictures are fetched at a time, and how long each may take before the film goes on without it. */
const AT_ONCE = 4, PATIENCE = 20_000

/** The pictures of the film, held so that none is downloaded twice, also with «Alle bildene». */
export function useFilm() {
  const [, redraw] = useState(0)
  const all = useRef(new Map<string, Found>())
  const state = useRef({ wanted: [] as string[], going: new Set<string>() })

  function goOn() {
    const mine = state.current
    while (mine.going.size < AT_ONCE) {
      const id = mine.wanted.find((one) => !mine.going.has(one) && all.current.get(one) === undefined)
      if (!id) return
      mine.going.add(id)
      const { going } = mine // another once the page is left: then nothing that comes counts
      let limit: ReturnType<typeof setTimeout>
      Promise.race([fetchPicture(id), new Promise((_, giveUp) => { limit = setTimeout(giveUp, PATIENCE) })]).then(() => {
        if (going !== mine.going) return
        const image = drawable(id)!
        all.current.set(id, { copy: softCopy(image), ratio: image.naturalWidth / image.naturalHeight, node: (isOld) => <Drawn image={image} alt="Bilde fra fjøset" old={isOld} /> })
      }).catch(() => { if (going === mine.going) all.current.set(id, 'failed') }).finally(() => {
        clearTimeout(limit)
        if (going !== mine.going) return
        going.delete(id)
        redraw((n) => n + 1)
        goOn()
      })
    }
  }
  useEffect(() => {
    goOn()
    return () => {
      state.current.going = new Set()
      giveUpAllBut([]) // what is on its way is nobody's any more
    }
  }, [])

  return {
    drawn: (id: string) => all.current.get(id),
    fetch: (ids: string[]) => {
      const mine = state.current
      for (const id of ids.slice(0, 1)) if (all.current.get(id) === 'failed' && !mine.wanted.includes(id)) all.current.delete(id) // it is tried again when the farmer comes back to it
      mine.wanted = ids
      goOn()
    },
  }
}
