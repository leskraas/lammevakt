import { useState } from 'react'

/** The sentence Lammevakt answers with comes word by word, once. The whole of it is there at once, so a screen reader says it once. `isStill`: it was there already. */
export function Words({ children, isStill = false }: { children: string; isStill?: boolean }) {
  const [wasThere] = useState(isStill)
  if (wasThere) return children
  return children.split(' ').flatMap((word, i) => {
    const span = <span key={i} className="lv-comes" style={{ animationDelay: `${i * 55}ms` }}>{word}</span>
    return i ? [' ', span] : [span]
  })
}
