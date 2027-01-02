import { createFileRoute } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { isAnswered, isComputer, isHomeScreen, joinAs, thisDevice, waitForYes, whatISee, type Device } from '../access'
import type { Seen } from '../access.server'
import { cabin } from '../example/pictures'
import { Frame } from '../Frame'
import { Qr } from '../Qr'
import { Welcome } from '../screens/Welcome'

const Example = lazy(() => import('../example/Example').then(({ Example }) => ({ default: Example })))

/** The way in, open to anybody. The invitation stands after the `#`, so neither the server nor a message app's preview sees it, and only «Bli med» uses it up. */
export const Route = createFileRoute('/inn')({
  ssr: false, // what it shows is up to the device
  head: () => ({ meta: [{ title: 'Lammevakt' }, { name: 'referrer', content: 'no-referrer' }] }),
  component: () => <div className="lv-app"><WayIn /></div>,
})

const NO_CONTACT = 'Får ikke kontakt med Lammevakt. Prøv igjen.'
const goIn = () => location.replace(new URLSearchParams(location.search).get('til') === 'stegene' ? '/kamera/pc' : '/') // not in the history: the invitation is used

const KEPT = 'bli-med'
/** This phone's key for its tap. Kept while the tab is open, so the tap is the same one also when the page was loaded again after an answer that got lost. */
function makeKey() {
  const fresh = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replace('=', '')
  try {
    const kept = sessionStorage.getItem(KEPT) ?? fresh()
    sessionStorage.setItem(KEPT, kept)
    return kept
  } catch {
    return fresh() // a browser that stores nothing
  }
}
const forgetKey = () => { try { sessionStorage.removeItem(KEPT) } catch {} }

type View = Seen['state'] | 'asking' | 'silent' | 'knock' | 'example'

function WayIn() {
  const [view, setView] = useState<View>('asking')
  const [by, setBy] = useState<string>()
  const [lambs, setLambs] = useState(false)
  const [failed, setFailed] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [invitation] = useState(() => /^#([\w-]{43})$/.exec(location.hash)?.[1])
  const [key] = useState(makeKey)
  const before = useRef<View>('stranger')

  async function look() {
    setView('asking')
    try {
      const seen = await whatISee(invitation, key)
      if (seen.state === 'in') return goIn()
      if (seen.state === 'invited') setBy(seen.by)
      setLambs(!!seen.lambs)
      setView(seen.state === 'stranger' && isHomeScreen() ? 'knock' : seen.state)
    } catch {
      setView('silent')
    }
  }
  useEffect(() => {
    look()
    const other = () => location.reload() // another link opened in the same tab
    addEventListener('hashchange', other)
    return () => removeEventListener('hashchange', other)
  }, [])

  async function join(name: string) {
    setBusy(true)
    setFailed(undefined)
    try {
      const { state } = await joinAs(name, invitation, key)
      if (state === 'in') {
        forgetKey()
        return goIn()
      }
      setView('used')
    } catch {
      setFailed(NO_CONTACT)
    }
    setBusy(false)
  }

  const seeNight = () => { before.current = view; setView('example') }
  const night = <button className="lv-btn lv-bare" onClick={seeNight}>Se en natt</button>
  const already = <button className="lv-btn" onClick={() => setView('knock')}>Er du alt med?</button>

  switch (view) {
    case 'in': case 'asking':
      return <Frame title="Lammevakt" className="lv-middle"><p className="heard" role="status">Et øyeblikk</p></Frame>
    case 'silent':
      return <Closed say="Får ikke kontakt med Lammevakt." foot={<button className="lv-btn lv-main" onClick={look}>Prøv igjen</button>} />
    case 'example':
      return <Suspense><Example done="Ferdig" onLeave={() => setView(before.current)} /></Suspense>
    case 'knock':
      return <Knocking home={isHomeScreen()} onSeen={look} />
    case 'invited': case 'first':
      return <Welcome sky={cabin().src} by={by} lambs={lambs} failed={failed} busy={busy} onJoin={join} onExample={by ? undefined : seeNight} />
    case 'farm':
      return <OnlyName failed={failed} busy={busy} onJoin={join} />
    case 'used':
      return <Closed say="Lenka virker ikke lenger." why="Den virker én gang, i ett døgn. Be om en ny fra en som er med." foot={<>{already}{night}</>} />
    case 'removed':
      return <Closed say="Du er ikke med lenger." why="Be om en ny lenke fra en som er med." foot={night} />
    case 'stranger':
      return (
        <div className="lv-page lv-welcome">
          <div className="lv-sky" aria-hidden="true"><img src={cabin().src} alt="" /></div>
          <main className="lv-main-part">
            <div className="lv-body">
              <h1 className="lv-hello">Se fjøset fra senga.</h1>
              <p>Er du ny? Be om en lenke fra en på gården.</p>
              {already}{night}
            </div>
          </main>
        </div>
      )
  }
}

const Closed = ({ say, why, foot }: { say: string; why?: string; foot: React.ReactNode }) => (
  <Frame title="Lammevakt" className="lv-middle" foot={foot}>
    <div className="lv-body"><h2 className="lv-say">{say}</h2>{why && <p className="lv-muted">{why}</p>}</div>
  </Frame>
)

/** A phone from the time of the farm's code: it is in, and lacks only a name. */
function OnlyName({ failed, busy, onJoin }: { failed?: string; busy: boolean; onJoin: (name: string) => void }) {
  const [name, setName] = useState('')
  const field = useRef<HTMLInputElement>(null)
  function withoutName() {
    document.cookie = 'uten-navn=ja; path=/; max-age=3600; samesite=lax' // asked again in an hour
    goIn()
  }
  const go = () => { if (!busy) name.trim() ? onJoin(name) : field.current?.focus() }
  return (
    <Frame title="Lammevakt" className="lv-name" foot={<>
      {failed && <button className="lv-btn lv-bare" onClick={withoutName}>Se fjøset uten navn</button>}
      <button className="lv-btn lv-main" aria-disabled={busy} onClick={go}>{busy ? 'Lagrer' : 'Fortsett'}</button>
    </>}>
      <div className="lv-body">
        <h2 className="lv-say">Du er alt inne.</h2>
        <p className="lv-muted">Koden på gården er borte. Nå er du med med navn, og merkingene dine er her fortsatt.</p>
        <label>Hva heter du?
          <input ref={field} className="lv-field" value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" autoCapitalize="words" spellCheck={false} maxLength={24} enterKeyHint="go" onKeyDown={(event) => { if (event.key === 'Enter') go() }} />
        </label>
        <p className="ac-failed" role="status">{failed}</p>
      </div>
    </Frame>
  )
}

/** How often a device that waits asks whether it has its yes. Never while nobody looks at it. */
const EVERY = 2_000

/** «Er du alt med?»: this device waits for a yes from a phone that is in. An iPhone's Home Screen app shows its number at once, for the same phone's Safari. */
function Knocking({ home, onSeen }: { home: boolean; onSeen: () => void }) {
  const [state, setState] = useState<'asking' | 'code' | 'number' | 'no' | 'gone' | 'full' | 'silent'>('asking')
  const [id, setId] = useState('')
  const [number, setNumber] = useState<number>()

  async function begin() {
    setState('asking')
    try {
      const kind: Device = home ? 'home' : isComputer() ? 'pc' : 'phone'
      const made = await waitForYes(kind)
      if (made.state === 'full') return setState('full')
      if (made.state !== 'waits') return onSeen() // it is in already, or was removed
      setId(made.id)
      setNumber(made.number)
      setState(home ? 'number' : 'code')
    } catch {
      setState('silent')
    }
  }
  useEffect(() => void begin(), [])

  const waits = state === 'code' || state === 'number'
  useEffect(() => {
    if (!waits) return
    let over = false, busy = false
    const ask = async () => {
      if (busy || document.hidden) return
      busy = true
      const said = await isAnswered().catch(() => null) // asked again soon
      busy = false
      if (over || !said) return
      if (said.state === 'in') return goIn()
      if (said.state === 'seen') { setNumber(said.number); setState('number') }
      if (said.state === 'no') setState('no')
      if (said.state === 'gone') home ? begin() : setState('gone') // its 10 minutes are over; the Home Screen has no button
    }
    const timer = setInterval(ask, EVERY)
    document.addEventListener('visibilitychange', ask)
    return () => { over = true; clearInterval(timer); document.removeEventListener('visibilitychange', ask) }
  }, [waits])

  const again = <button className="lv-btn lv-main" onClick={begin}>Prøv igjen</button>
  switch (state) {
    case 'asking':
      return <Frame title="Lammevakt" className="lv-middle"><p className="heard" role="status">Et øyeblikk</p></Frame>
    case 'code':
      return (
        <Frame title="Lammevakt" className="lv-middle">
          <div className="lv-body">
            <h2 className="lv-say">Er du alt med?</h2>
            <p className="lv-muted">Pek på koden med en telefon som er med.</p>
            <Qr text={`${location.origin}/slipp-inn#${id}`} label={`QR-kode for ${thisDevice()}`} />
            <p className="lv-small lv-muted">Er du ny? Be om en lenke fra en på gården.</p>
          </div>
        </Frame>
      )
    case 'number':
      return (
        <Frame title="Lammevakt" className="lv-middle">
          <div className="lv-body" role="status">
            <h2 className="lv-say">{home ? 'Åpne Lammevakt i Safari og si ja der.' : 'Si ja på telefonen.'}</h2>
            <p className="ac-number">{number}</p>
            <p className="lv-muted">Se etter det samme tallet. Så kommer du inn her av deg selv.</p>
            {home && <p className="lv-small lv-muted">Appen på Hjem-skjermen kjenner deg ikke igjen før det.</p>}
          </div>
        </Frame>
      )
    case 'no': return <Closed say="Telefonen sa nei." foot={again} />
    case 'gone': return <Closed say="Koden virker ikke lenger." why="Den virker i ti minutter." foot={again} />
    case 'full': return <Closed say="Mange venter på å slippe inn." why="Prøv igjen om ti minutter." foot={again} />
    case 'silent': return <Closed say="Får ikke kontakt med Lammevakt." foot={again} />
  }
}
