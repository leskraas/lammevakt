import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { account, type Account } from '../api'
import { chevronLeft, chevronRight } from '../icon'
import { Live } from '../Live'
import { Retry } from '../Retry'
import { PATIENCE } from '../times'

/** The step is in the address, so the browser's own back button and a reload keep it. */
export const Route = createFileRoute('/kamera_/pc')({
  component: Page,
  head: () => ({ meta: [{ title: 'Bruk en PC' }] }),
  validateSearch: ({ steg }: Record<string, unknown>): { steg?: number } => (STEPS.some((_, i) => i + 1 === steg) ? { steg: steg as number } : {}),
})

const STEPS = ['Posisjon: hele bingen i bildet', 'FTP: hvor bildene skal', 'Bevegelse, ikke mennesker', 'Snapshot: hvor ofte', 'Se at det virker']
/** Seconds between two pictures, and the guide's estimate of GB for a day and for 30 days (kameraoppsett.md, «Hvor mye data»). */
const DATA: Record<number, [number, number]> = { 5: [6, 180], 10: [3, 90], 15: [2, 60], 30: [1, 30] }

const never = () => () => {}
/** A mouse, and not the width: the window can be narrow beside FoscamVMS. Null until the browser can say. */
const useIsPc = () => useSyncExternalStore(never, () => matchMedia('(pointer: fine)').matches, () => null)

function Page() {
  const isPc = useIsPc()
  const { steg } = Route.useSearch()
  const step = steg ?? (isPc ? 1 : undefined)
  const [every, setEvery] = useState(15)
  const title = useRef<HTMLHeadingElement>(null)
  const toTitle = () => title.current?.focus()

  const shown = useRef(step)
  useEffect(() => {
    if (shown.current !== undefined && shown.current !== step) toTitle() // not when the page opens
    shown.current = step
  }, [step])

  return (
    <main className="connect">
      <header className="lv-top">
        <Link to="/kamera" className="lv-btn lv-bare lv-back">{chevronLeft}Koble til kamera</Link>
      </header>
      {step && <p className="lv-muted lv-small step-of">Steg {step} av {STEPS.length}</p>}
      <h1 className="lv-h1 setup-title" ref={title} tabIndex={-1}>{step ? STEPS[step - 1] : 'Bruk en PC'}</h1>
      {!step && isPc === false && (
        <>
          <div className="step">
            <p>Åpne denne adressen på PC-en:</p>
            <p className="address">{location.host}/kamera/pc</p>
            <p>Skriv gårdskoden der. Så kommer stegene ett for ett.</p>
          </div>
          <Live onGone={toTitle} />
          <Link to="/kamera/pc" search={{ steg: 1 }} className="lv-btn lv-bare lv-way">Vis stegene her{chevronRight}</Link>
        </>
      )}
      {step === 1 && <Position />}
      {step === 2 && <Ftp onGone={toTitle} />}
      {step === 3 && <Motion />}
      {step === 4 && <Snapshot every={every} setEvery={setEvery} />}
      {step === 5 && (
        <>
          <div className="step">
            <p>Start kameraet på nytt: <b>Device Settings → System → Reboot</b>. Gå så gjennom bingen, så noe rører seg.</p>
          </div>
          <Live onGone={toTitle} untilLogin={<>Se etter skrivefeil i <b>FTP server</b> og <b>Username</b>. <b>Mode</b> skal være <b>PASV</b>, og <b>Port</b> <b>21</b>.</>} />
        </>
      )}
      {step && (
        <nav className="steps step-nav" aria-label="Steg">
          {step > 1 ? <Link to="/kamera/pc" search={{ steg: step - 1 }} className="lv-btn">Forrige</Link> : <span />}
          {step < STEPS.length && <Link to="/kamera/pc" search={{ steg: step + 1 }} className="lv-btn lv-main">Neste</Link>}
        </nav>
      )}
    </main>
  )
}

const Path = ({ children }: { children: string }) => <p><b>Device Settings → {children}</b></p>

const Position = () => (
  <div className="step">
    <p>Ingen av stegene er prøvd på et ekte SD4 ennå. Vi spør aldri om passordet til kameraet.</p>
    <p>Åpne kameraet i <b>FoscamVMS</b> (foscam.com/vms). Snu med pilene og zoom med <b>+</b> ved <b>Focus</b>, til hele bingen synes.</p>
    <p>Trykk <b>+</b> ved <b>Preset</b>, og skriv navnet:</p>
    <Values of={[['Preset', 'binge']]} />
    <Path>PTZ → PTZ parameters</Path>
    <p>Sett <b>Start-up option</b> til <b>Go to preset position</b>, velg <b>binge</b> og trykk <b>Save</b>. Ikke start <b>Cruise</b>.</p>
  </div>
)

/** Asks for the account when the step opens, and lets go of it when the step is left. */
function Ftp({ onGone }: { onGone: () => void }) {
  const [said, setSaid] = useState<Account | 'asking' | 'silent'>('asking')
  const question = useRef<AbortController>(null)

  async function ask() {
    question.current?.abort()
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    const answer = await account({ signal: mine.signal }).catch(() => 'silent' as const)
    clearTimeout(limit)
    if (mine === question.current) setSaid(answer)
  }
  useEffect(() => {
    ask()
    return () => {
      question.current?.abort()
      question.current = null
    }
  }, [])

  return (
    <div className="step">
      <Path>Network → FTP</Path>
      {typeof said === 'object'
        ? <Values of={[['FTP server', said.server], ['Port', String(said.port)], ['Mode', 'PASV'], ['Username', said.user], ['Password', said.password]]} />
        : <p role="status">{said === 'asking' ? 'Henter verdiene' : 'Får ikke kontakt med Lammevakt'}</p>}
      {said === 'silent' && <Retry ask={ask} onGone={onGone} />}
      <p>Passordet kan bare brukes til å sende bilder til oss. Det er ikke kameraets eget.</p>
      <p>Trykk <b>Save</b>, så <b>Test</b>. Godtar ikke kameraet servernavnet, stopp og si fra til oss.</p>
    </div>
  )
}

const Motion = () => (
  <div className="step">
    <p>I Foscam-appen: <b>More Function → Motion Detection</b>. Velg <b>Motion detection</b>, ikke <b>Device-side Human Detection</b>. Bruker du den som alarm, si fra til oss først.</p>
    <Path>Detector → Motion Detection</Path>
    <p><b>Detection switch</b>: <b>On</b>. <b>Set detection area</b>: hele bingen.</p>
    <Values of={[['Sensitivity', 'High'], ['Trigger interval', '5s'], ['Snap interval', '5s']]} />
    <p>Under <b>Action</b>: slå av <b>Camera sound</b>, <b>PC sound</b>, <b>Record</b> og <b>Take snapshot</b>. Trykk <b>All</b> under <b>Schedule</b>, så <b>Save</b>.</p>
    <Path>Detector → Sound Detection</Path>
    <p>Slå av <b>Record</b> og <b>Take snapshot</b>, så <b>Save</b>.</p>
  </div>
)

const Snapshot = ({ every, setEvery }: { every: number; setEvery: (seconds: number) => void }) => (
  <div className="step">
    <p id="every">Et bilde hvert</p>
    <div className="intervals" role="group" aria-labelledby="every">
      {Object.keys(DATA).map(Number).map((seconds) => (
        <button key={seconds} type="button" className="lv-btn" aria-pressed={seconds === every} onClick={() => setEvery(seconds)}>{seconds} sek</button>
      ))}
    </div>
    <p className="lv-small" role="status">Rundt {DATA[every][0]} GB i døgnet, {DATA[every][1]} GB på 30 dager. Et anslag.</p>
    <Path>Video → Snapshot</Path>
    <p>Slå på <b>Enable timing to capture</b>.</p>
    <Values of={[['Manual snap quality', 'Medium'], ['Pictures save to', 'FTP'], ['Capture interval', String(every)]]} />
    <p>Trykk <b>All</b> under <b>Schedule</b>, så <b>Save</b>.</p>
    <p>Si fra til familie og avløsere at kameraet tar bilder.</p>
  </div>
)

/** What goes into the camera's fields: the field's name in FoscamVMS and our value. */
const Values = ({ of }: { of: [string, string][] }) => <ul className="lv-list values">{of.map(([name, value]) => <Value key={name} name={name} value={value} />)}</ul>

function Value({ name, value }: { name: string; value: string }) {
  const [word, setWord] = useState<'Kopier' | 'Kopiert' | 'Ikke kopiert'>('Kopier')
  const back = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(back.current), [])
  useEffect(() => setWord('Kopier'), [value]) // another interval is not copied yet

  async function copy() {
    const went = await Promise.resolve().then(() => navigator.clipboard.writeText(value)).then(() => true, () => false)
    clearTimeout(back.current)
    setWord(went ? 'Kopiert' : 'Ikke kopiert')
    back.current = setTimeout(() => setWord('Kopier'), 2_000)
  }
  return (
    <li className="value">
      <div>
        <p className="lv-muted lv-small">{name}</p>
        <p className="is">{value}</p>
      </div>
      <button type="button" className="lv-btn" aria-label={`${word} ${name}`} onClick={copy}>{word}</button>
      <span className="unseen" role="status">{word !== 'Kopier' && word}</span>
    </li>
  )
}
