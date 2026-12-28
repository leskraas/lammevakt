import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { people, remove, takeBack, thisDevice, type Person } from '../access'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { dateOf } from '../times'
import { Way } from '../way'

export const Route = createFileRoute('/folk')({ ssr: false, component: () => <div className="lv-app"><People /></div>, head: () => ({ meta: [{ title: 'Hvem er med' }] }) })

const DAY = 86_400_000
const joined = (at: number) => `Ble med ${dateOf(at) === dateOf(Date.now()) ? 'i dag' : dateOf(at) === dateOf(Date.now() - DAY) ? 'i går' : dateOf(at)}`
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
const signal = () => AbortSignal.timeout(15_000) // the database may wake, and the receiver has its own 5 seconds

function People() {
  const [all, setAll] = useState<Person[]>()
  const [isSilent, setSilent] = useState(false)
  const [busy, setBusy] = useState<number>()
  const [failed, setFailed] = useState<{ id: number; what: 'remove' | 'takeBack' }>()

  async function look() {
    setSilent(false)
    try {
      setAll(await people({ signal: signal() }))
    } catch {
      setSilent(true)
    }
  }
  useEffect(() => void look(), [])

  async function change(id: number, what: 'remove' | 'takeBack') {
    if (busy) return
    setBusy(id)
    setFailed(undefined)
    try {
      const state = what === 'remove' ? await remove({ data: id, signal: signal() }) : (await takeBack({ data: id, signal: signal() }), 'in' as const)
      setAll((now) => now?.map((one) => (one.id === id ? { ...one, state } : one)))
      if (what === 'remove' && state === 'in') look() // somebody else has changed the list meanwhile
    } catch {
      setFailed({ id, what })
    }
    setBusy(undefined)
  }

  const isAlone = all && all.filter(({ state }) => state === 'in').length === 1
  return (
    <Frame title="Hvem er med" back={{ to: '/garden', label: 'Gården' }} tab="/garden" foot={<>
      {useMarkSlip()}
      <Way className="lv-btn lv-main" to="/folk/inviter">Inviter noen</Way>
      <Way className="lv-btn lv-bare" to="/folk/pc">PC eller ny telefon</Way>
    </>}>
      <div className="lv-body">
        <h2 className="lv-say">Hvem er med</h2>
        <p className="lv-muted">Alle ser bildene fra fjøset. Hver telefon slår på varsler selv.</p>
        {isSilent && <div className="lv-slip"><p>Får ikke kontakt med Lammevakt.</p><button className="lv-word" onClick={look}>Prøv igjen</button></div>}
        {all && (
          <ul className="lv-glass lv-rows">
            {all.map((one) => <Row key={one.id} one={one} busy={busy === one.id} failed={failed?.id === one.id ? failed.what : undefined} onChange={(what) => change(one.id, what)} />)}
          </ul>
        )}
        {isAlone && <p className="lv-below">Den siste som er med, kan ikke fjernes.</p>}
      </div>
    </Frame>
  )
}

function Row({ one: { name, joinedAt, me, state }, busy, failed, onChange }: { one: Person; busy: boolean; failed?: 'remove' | 'takeBack'; onChange: (what: 'remove' | 'takeBack') => void }) {
  const first = <span className="ac-first" aria-hidden="true">{[...name][0].toUpperCase()}</span>
  const button = (what: 'remove' | 'takeBack', words: string) => <button className="lv-word" aria-disabled={busy} aria-label={`${words}: ${name}`} onClick={() => onChange(what)}>{words}</button>
  // Not done before the receiver knows it too: until then they may still see the pictures.
  if (state === 'leaving' || failed === 'remove') {
    return <li className="lv-row ac-waits">{first}<span role="status"><b>{name} er ikke fjernet ennå.</b><small>{busy ? 'Prøver' : 'Får ikke kontakt.'}</small></span>{button('remove', 'Prøv igjen')}</li>
  }
  if (state === 'removed') {
    return <li className="lv-row ac-out">{first}<span><b>{name}</b><small role="status">{failed ? 'Ikke angret. Får ikke kontakt.' : 'Er ikke med lenger'}</small></span>{button('takeBack', 'Angre')}</li>
  }
  return <li className="lv-row">{first}<span><b>{name}</b><small>{me ? capital(thisDevice()) : joined(joinedAt)}</small></span>{!me && (busy ? <span className="lv-muted" role="status">Fjerner</span> : button('remove', 'Fjern'))}</li>
}
