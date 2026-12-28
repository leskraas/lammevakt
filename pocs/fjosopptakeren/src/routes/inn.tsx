import { createFileRoute } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { askDoor, deviceNow, type Device, type Seen, type Waiting } from '../access'
import css from '../access.css?url'
import { Code } from '../Code'
import { cabin } from '../example/pictures'
import { Frame } from '../Frame'
import { unhurried } from '../Retry'
import { Welcome } from '../screens/Welcome'
import { MINUTE } from '../times'
import { Heading, TheNumber, TryAgain } from '../WayIn'

const Example = lazy(() => import('../example/Example').then(({ Example }) => ({ default: Example })))

/** The way in, open to anybody: it holds nothing of the farm's, and asks who this is with the invitation from after the `#`. */
export const Route = createFileRoute('/inn')({
  ssr: false, // the server can't see what stands after the `#`
  head: () => ({ meta: [{ title: 'Lammevakt' }, { name: 'robots', content: 'noindex' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: WayIn,
})

const FARM = '/'
/** To the farm, without the invitation in the browser's history. */
const goIn = () => location.replace(FARM)

/** What this device makes up before its first tap, so that the same tap again finds the access it made. Kept for as long as the server takes it. */
function tapOf(token = '') {
  const kept = JSON.parse(sessionStorage.getItem('tap') ?? 'null') as { token: string; tap: string; at: number } | null
  if (kept?.token === token && Date.now() - kept.at < 9 * MINUTE) return kept.tap
  const tap = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replace('=', '')
  sessionStorage.setItem('tap', JSON.stringify({ token, tap, at: Date.now() }))
  return tap
}

type View = Seen | { state: 'asking' | 'silent' | 'knocking' | 'example' }

function WayIn() {
  const [view, setView] = useState<View>({ state: 'asking' })
  const token = useRef<string>(undefined)

  async function ask() {
    token.current = location.hash.slice(1) || undefined
    try {
      const seen = await askDoor('hvem', { token: token.current })
      if (seen.state === 'in') return goIn()
      setView(deviceNow() === 'home' && seen.state !== 'invited' && seen.state !== 'farm' && seen.state !== 'removed' ? { state: 'knocking' } : seen)
    } catch {
      setView({ state: 'silent' })
    }
  }
  useEffect(() => {
    ask()
    addEventListener('hashchange', ask) // another link, opened in the same tab
    return () => removeEventListener('hashchange', ask)
  }, [])

  const example = () => setView({ state: 'example' })
  const knock = () => setView({ state: 'knocking' })
  const already = <button className="lv-btn" onClick={knock}>Er du alt med?</button>
  const aNight = <button className="lv-btn lv-bare" onClick={example}>Se en natt</button>

  switch (view.state) {
    case 'example': return <Suspense><Example /></Suspense>
    case 'invited': return <App><Invited by={view.by} token={token.current} onExample={example} onUsed={() => setView({ state: 'used' })} /></App>
    case 'farm': return <App><OnlyName /></App>
    case 'knocking': return <App><Knocking device={deviceNow()} /></App>
    case 'used': return <App><Says title="Lenka virker ikke lenger." foot={<>{already}{aNight}</>}>Den virker én gang, i ett døgn. Be om en ny fra en som er med.</Says></App>
    case 'removed': return <App><Says title="Du er ikke med lenger." foot={aNight}>Be om en ny lenke fra en som er med.</Says></App>
    case 'stranger': return <App><Says title="Se fjøset fra senga." foot={<>{already}{aNight}</>}>Er du ny? Be om en lenke fra en på gården.</Says></App>
    case 'silent': return <App><Says title="Får ikke kontakt med Lammevakt." foot={<TryAgain ask={ask} />} /></App>
    default: return <App><Frame title="Lammevakt">{null}</Frame></App>
  }
}

const App = ({ children }: { children: ReactNode }) => <div className="lv-app">{children}</div>

const Says = ({ title, foot, children }: { title: string; foot?: ReactNode; children?: ReactNode }) => (
  <Frame title="Lammevakt" foot={foot} key={title}>
    <div className="lv-body lv-mid"><Heading>{title}</Heading>{children && <p className="lv-muted">{children}</p>}</div>
  </Frame>
)

/** Sends the name. `failed`: no answer came, and the same tap again is safe. */
function useJoin(token: string | undefined, onUsed: () => void) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  async function join(name: string) {
    setState('busy')
    try {
      const { state } = await unhurried(askDoor('bli-med', { token, name, tap: tapOf(token) }))
      if (state === 'used') return onUsed()
      sessionStorage.removeItem('tap')
      goIn()
    } catch {
      setState('failed')
    }
  }
  return { state, join }
}

function Invited({ by, token, onExample, onUsed }: { by: string | null; token?: string; onExample: () => void; onUsed: () => void }) {
  const { state, join } = useJoin(token, onUsed)
  const words = by === null ? { onExample } : { title: `${by} vil ha deg med i fjøset.`, about: 'Du ser bildene fra fjøset. Varsler slår du på etterpå.' }
  return <Welcome sky={cabin().src} {...words} onJoin={join} busy={state === 'busy'} says={state === 'failed' ? 'Får ikke kontakt med Lammevakt. Prøv igjen.' : undefined} />
}

/** A phone that got in with the farm's code: it stays in, and only needs a name. When that can't be stored, it goes on without one for an hour. */
function OnlyName() {
  const [name, setName] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const { state, join } = useJoin(undefined, () => {})
  const go = () => (name.trim() ? state !== 'busy' && join(name.trim()) : field.current?.focus())
  const later = () => {
    document.cookie = 'lammevakt-senere=ja; path=/; max-age=3600; samesite=lax'
    goIn()
  }
  const foot = (
    <>
      <button className="lv-btn lv-main" aria-disabled={state === 'busy'} onClick={go}>Fortsett</button>
      {state === 'failed' && <button className="lv-btn lv-bare" onClick={later}>Se fjøset uten navn</button>}
    </>
  )
  return (
    <Frame title="Lammevakt" foot={foot}>
      <div className="lv-body" style={{ justifyContent: 'center' }}>
        <Heading>Du er alt inne.</Heading>
        <p className="lv-muted">Koden på gården er borte. Nå er du med med navn, og merkingene dine er her fortsatt.</p>
        <label>Hva heter du?
          <input ref={field} className="lv-field" value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" autoCapitalize="words" spellCheck={false} maxLength={24} enterKeyHint="go" onKeyDown={(event) => { if (event.key === 'Enter') go() }} />
        </label>
        <p className="lv-small" role="status">{state === 'failed' && 'Navnet er ikke lagret. Får ikke kontakt med Lammevakt.'}</p>
      </div>
    </Frame>
  )
}

/** How often a device that waits asks, and how long it goes on by itself: each question keeps the database awake. */
const EVERY = 2_000
const MOST = 30 * MINUTE

/** A PC, a new phone or the Home Screen that waits for a yes. It goes on by itself, also when what it waits with has run out. */
function Knocking({ device }: { device: Device }) {
  const [said, setSaid] = useState<Waiting | 'silent' | 'tired'>()
  const again = useRef(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    const from = Date.now()
    let timer: ReturnType<typeof setTimeout>, isOver = false
    async function ask() {
      if (!document.hidden) {
        try {
          const now = await askDoor('bank', { device, again: again.current })
          again.current = false
          if (isOver) return
          if (now.state === 'in') return goIn()
          setSaid(now)
          if (now.state === 'no' || now.state === 'full') return
        } catch {
          if (isOver) return
          setSaid('silent')
        }
        if (Date.now() - from > MOST) return setSaid('tired')
      }
      timer = setTimeout(ask, EVERY)
    }
    ask()
    return () => { isOver = true; clearTimeout(timer) }
  }, [round])
  const restart = (isNew: boolean) => { again.current = isNew; setSaid(undefined); setRound(round + 1) }

  const start = (words: string) => <button className="lv-btn" onClick={() => restart(true)}>{words}</button>
  if (said === 'tired') return <Says key="tired" title="Ingen har sagt ja ennå." foot={start('Prøv igjen')} />
  if (said === 'silent') return <Says key="silent" title="Får ikke kontakt med Lammevakt.">Denne siden prøver igjen av seg selv.</Says>
  if (said?.state === 'no') return <Says key="no" title="Du ble ikke sluppet inn." foot={start(device === 'home' ? 'Prøv igjen' : 'Vis koden igjen')} />
  if (said?.state === 'full') return <Says key="full" title="For mange venter nå." foot={start('Prøv igjen')}>Prøv igjen om ti minutter.</Says>
  const knock = said && 'id' in said ? said : undefined
  if (device === 'home') {
    return (
      <Frame title="Lammevakt">
        <div className="lv-body lv-mid">
          <Heading>Åpne Lammevakt i Safari og si ja der.</Heading>
          {knock && <TheNumber>{knock.number}</TheNumber>}
          <p className="lv-muted">Se etter det samme tallet. Så kommer du inn her av deg selv.</p>
          <p className="lv-muted lv-small">Appen på Hjem-skjermen kjenner deg ikke igjen før det.</p>
        </div>
      </Frame>
    )
  }
  if (knock?.state === 'seen') {
    return (
      <Frame title="Lammevakt" key="seen" foot={<button className="lv-btn lv-bare" onClick={() => restart(true)}>Vis koden igjen</button>}>
        <div className="lv-body lv-mid"><Heading>Si ja på telefonen.</Heading><TheNumber>{knock.number}</TheNumber><p className="lv-muted">Det samme tallet står der.</p></div>
      </Frame>
    )
  }
  return (
    <Frame title="Lammevakt" key="code">
      <div className="lv-body lv-mid lv-close">
        <Heading>Er du alt med?</Heading>
        <p className="lv-muted">Pek på koden med en telefon som er med.</p>
        <Code carries={knock && `${location.origin}/slipp-inn#${knock.id}`} label="Kode å peke på med telefonen" />
        <p className="lv-muted lv-small">Er du ny? Be om en lenke fra en på gården.</p>
      </div>
    </Frame>
  )
}
