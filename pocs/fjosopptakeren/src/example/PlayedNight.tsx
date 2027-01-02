import { useMemo, useState } from 'react'
import { nightOf, type Note } from '../night'
import { Film } from '../screens/Film'
import { Night } from '../screens/Night'
import { MINUTE, TEN } from '../times'
import { ewe, eweTurned, eweWithLamb } from './pictures'

// The night before, for the one-file journey: drawn, and with one silent note to answer.

let kept: boolean | undefined // the answer, for as long as the file is open

/** When it happened: 03:14 in the night that is over, whatever the time is now. */
function lastNight(now: number) {
  const night = nightOf(now), from = night.isOver ? night.from : night.from - 24 * 60 * MINUTE, to = night.isOver ? night.to : night.to - 24 * 60 * MINUTE
  return { from, to, born: from + 5 * 60 * MINUTE + 14 * MINUTE }
}

export function PlayedNight({ now, by }: { now: number; by: string }) {
  const { to, born } = lastNight(now), at = Math.max(to + 30 * MINUTE, Math.min(now, to + 15 * 60 * MINUTE))
  const [isRight, setRight] = useState(kept)
  const note: Note = { key: 'note', at: born, from: born - MINUTE, lambs: 1, picture: 'lamb', isRight, isLogged: !!isRight }
  return (
    <Night
      now={at} picture={eweWithLamb()} gaps={[]} hasFilm
      told={{ now: at, looked: true, blind: [], alerts: 0, notes: [note], happened: isRight ? [{ what: 'lamb', at: born, from: born - MINUTE, name: 'Lam 1', lambing: 1, step: 1, of: 'Lamming 03:14', by }] : [] }}
      thumb={() => <img className="lv-thumb lv-whole lv-little" src={eweWithLamb().src} alt="" />}
      onSay={async (_, answer) => { kept = answer ?? undefined; setRight(kept); return true }}
    />
  )
}

export function PlayedFilm({ now }: { now: number }) {
  const { from, to, born } = lastNight(now)
  const pictures = useMemo(() => [...Array.from({ length: 48 }, (_, i) => from + i * TEN), born].sort((a, b) => a - b).map((at, i) => ({ at, id: at >= born ? 'lamb' : i % 9 > 5 ? 'turned' : 'ewe' })), [from])
  const drawn = (id: string) => { const shown = id === 'lamb' ? eweWithLamb() : id === 'turned' ? eweTurned() : ewe(); return { node: () => <img className="lv-img" {...shown} />, copy: shown.src } }
  return <Film from={from} to={to} morning={to} pictures={pictures} gaps={[]} happened={[{ at: born, name: 'Så et lam' }]} drawn={drawn} fetch={() => {}} />
}
