import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { isPc, people, remove, restore, type Person } from '../access'
import css from '../access.css?url'
import { Frame } from '../Frame'
import { unhurried } from '../Retry'
import { dateOf } from '../times'
import { Heading, TryAgain } from '../WayIn'

/** «Hvem er med»: everybody who sees the barn, and a way to shut one out. */
export const Route = createFileRoute('/folk')({
  head: () => ({ meta: [{ title: 'Hvem er med, Lammevakt' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: Folk,
})

/** How long to wait: a removal asks the receiver too. */
const PATIENCE = 12_000
const inTime = () => ({ signal: AbortSignal.timeout(PATIENCE) })

const DAY = 86_400_000
function joined(at: number) {
  const day = dateOf(at)
  return day === dateOf(Date.now()) ? 'Ble med i dag' : day === dateOf(Date.now() - DAY) ? 'Ble med i går' : `Ble med ${day}`
}

type Tap = { id: number; what: 'remove' | 'restore'; isFailed?: boolean }

function Folk() {
  const [list, setList] = useState<Person[] | 'asking' | 'silent'>('asking')
  const [tap, setTap] = useState<Tap>()
  const [said, say] = useState('')
  const last = useRef(0)

  const ask = () => people(inTime()).then(setList, () => setList('silent'))
  useEffect(() => void ask(), [])

  async function change({ id, name }: Person, what: Tap['what']) {
    if (tap && !tap.isFailed) return
    const mine = ++last.current
    setTap({ id, what })
    say('')
    try {
      const now = await unhurried((what === 'remove' ? remove : restore)({ data: id, ...inTime() }))
      if (mine !== last.current) return
      setList(now)
      setTap(undefined)
      const { state } = now.find((one) => one.id === id)!
      say(state === 'leaving' ? `${name} er ikke fjernet ennå.` : state === 'out' ? `${name} er fjernet` : `${name} er med igjen`)
    } catch {
      setTap({ id, what, isFailed: true })
      say(what === 'remove' ? `${name} er ikke fjernet ennå.` : `${name} er ikke med igjen ennå.`)
    }
  }

  const all = typeof list === 'string' ? [] : list
  const foot = (
    <>
      <Link className="lv-btn lv-main" to="/folk/inviter">Inviter noen</Link>
      <Link className="lv-btn lv-bare" to="/folk/pc">PC eller ny telefon</Link>
    </>
  )
  return (
    <div className="lv-app">
      <Frame title="Hvem er med" back={{ to: '/garden', label: 'Gården' }} tab="/garden" foot={list === 'silent' ? <TryAgain ask={ask} /> : foot}>
        <div className="lv-body" style={{ paddingTop: 4 }}>
          <p className="lv-say" aria-hidden="true">Hvem er med</p>
          {list === 'silent' ? <Heading>Får ikke kontakt med Lammevakt.</Heading> : <p className="lv-muted">Alle ser bildene fra fjøset. Hver telefon slår på varsler selv.</p>}
          {list === 'asking' && <p className="heard" role="status">Henter hvem som er med</p>}
          {list !== 'silent' && (
            <ul className="lv-glass lv-rows">
              {list === 'asking' && <li><div className="lv-row" /></li>}
              {all.map((one) => <Row key={one.id} person={one} tap={tap?.id === one.id ? tap : undefined} onChange={(what) => change(one, what)} />)}
            </ul>
          )}
          {all.filter(({ state }) => state !== 'out').length === 1 && <p className="lv-muted lv-small">Den siste som er med, kan ikke fjernes.</p>}
          <p className="heard" role="status">{said}</p>
        </div>
      </Frame>
    </div>
  )
}

/** One person. A removal or a way back that did not get through is dashed, with «Prøv igjen», as a mark that is not stored. */
function Row({ person, tap, onChange }: { person: Person; tap?: Tap; onChange: (what: Tap['what']) => void }) {
  const { name, state, isMe, joinedAt } = person
  const isBusy = !!tap && !tap.isFailed
  const undone = tap?.isFailed ? tap.what : state === 'leaving' ? 'remove' : undefined
  const isOut = state !== 'in'
  const what = undone ?? (isOut ? 'restore' : 'remove')
  const words = undone ? (undone === 'remove' ? `${name} er ikke fjernet ennå.` : `${name} er ikke med igjen ennå.`)
    : isOut ? 'Fjernet. Ser ikke fjøset lenger' : isMe ? (isPc() ? 'Denne PC-en' : 'Denne telefonen') : joined(joinedAt)
  const about = undone ? `Prøv igjen, ${name}` : isOut ? `Angre fjerning av ${name}` : `Fjern ${name}`
  return (
    <li className={undone ? 'lv-leaving' : isOut ? 'lv-out' : undefined}>
      <div className="lv-row">
        <i className="lv-face" aria-hidden="true">{[...name][0].toUpperCase()}</i>
        <span><b>{name}</b><small>{words}</small></span>
        {!isMe && <button className="lv-word" aria-label={about} aria-disabled={isBusy} onClick={() => !isBusy && onChange(what)}>{undone ? 'Prøv igjen' : isOut ? 'Angre' : 'Fjern'}</button>}
      </div>
    </li>
  )
}
