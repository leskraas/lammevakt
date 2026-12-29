import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { people, remove, takeBack, thisDevice, type Person } from '../access'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { Retry } from '../Retry'
import { dateOf } from '../times'
import { toTitle } from '../usePassOn'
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
  const [failed, setFailed] = useState<{ id: number; what: Change }>()

  async function look() {
    try {
      setAll(await people({ signal: signal() }))
      setSilent(false)
    } catch {
      setSilent(true)
    }
  }
  useEffect(() => void look(), [])

  async function change(id: number, what: Change) {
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
        <div className={!all && !isSilent ? 'lv-group' : isSilent ? undefined : 'heard'} role="status">
          {isSilent ? <p className="lv-muted">Får ikke kontakt med Lammevakt.</p> : all ? 'Lista er hentet' : <><p className="lv-muted">Henter hvem som er med</p><div className="lv-glass lv-row-waits" /></>}
        </div>
        {isSilent && <Retry ask={look} onGone={toTitle} />}
        {all && (
          <ul className="lv-glass lv-rows">
            {all.map((one) => <Row key={one.id} one={one} busy={busy === one.id} waits={!!busy} failed={failed?.id === one.id ? failed.what : undefined} onChange={(what) => change(one.id, what)} />)}
          </ul>
        )}
        {isAlone && <p className="lv-below">Den siste som er med, kan ikke fjernes.</p>}
      </div>
    </Frame>
  )
}

type Change = 'remove' | 'takeBack'
type RowProps = {
  one: Person
  /** This row's own change is on its way. */
  busy: boolean
  /** Somebody's is, and until it has its answer no other can begin. */
  waits: boolean
  failed?: Change
  onChange: (what: Change) => void
}
/** One who is in, or was. The button is the same one all the way, so the focus stays on it. */
function Row({ one: { name, joinedAt, me, state }, busy, waits, failed, onChange }: RowProps) {
  // Not done before the receiver knows it too: until then they may still see the pictures.
  const isLeaving = state === 'leaving' || failed === 'remove'
  const isOut = !isLeaving && state === 'removed'
  const what = isOut ? 'takeBack' : 'remove'
  const words = isLeaving ? busy ? 'Prøver' : 'Prøv igjen' : isOut ? busy ? 'Angrer' : 'Angre' : busy ? 'Fjerner' : 'Fjern'
  return (
    <li className={isLeaving ? 'lv-row ac-waits' : isOut ? 'lv-row ac-out' : 'lv-row'}>
      <span className="ac-first" aria-hidden="true">{[...name][0].toUpperCase()}</span>
      {isLeaving ? <span role="status"><b>{name} er ikke fjernet ennå.</b>{!busy && <small>Får ikke kontakt.</small>}</span>
        : isOut ? <span><b>{name}</b><small role="status">{failed ? 'Ikke angret. Får ikke kontakt.' : 'Er ikke med lenger'}</small></span>
        : <span><b>{name}</b><small>{me ? capital(thisDevice()) : joined(joinedAt)}</small></span>}
      {(!me || isLeaving || isOut) && <button className="lv-word" type="button" aria-busy={busy} aria-disabled={waits} aria-label={`${words}: ${name}`} onClick={() => onChange(what)}>{words}</button>}
    </li>
  )
}
