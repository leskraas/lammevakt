import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { account, type Account } from '../api'
import { Ask } from '../Ask'
import { Frame } from '../Frame'
import type { PlaceId } from '../help'
import { Live } from '../Live'
import { useMarkSlip } from '../MarkButtons'
import { Retry } from '../Retry'
import { PATIENCE } from '../times'
import { useHelp } from '../useHelp'
import { toTitle } from '../usePassOn'

/** The step and the chosen interval are in the address, so the browser's own back button and a reload keep them. */
export const Route = createFileRoute('/kamera_/pc')({
  component: Page,
  head: () => ({ meta: [{ title: 'Bruk en PC, Lammevakt' }] }),
  validateSearch: ({ steg, hvert }: Record<string, unknown>): { steg?: number; hvert?: number } => ({
    ...(STEPS.some((_, i) => i + 1 === steg) && { steg: steg as number }),
    ...(DATA.some(({ seconds }) => seconds === hvert) && { hvert: hvert as number }),
  }),
})

const STEPS = ['Posisjon: hele bingen i bildet', 'FTP: hvor bildene skal', 'Bevegelse, ikke mennesker', 'Snapshot: hvor ofte', 'Se at det virker']
/** Seconds between two pictures, and the guide's estimate of GB for a day and for 30 days (kameraoppsett.md, «Hvor mye data»). */
const DATA = [{ seconds: 5, day: 6, month: 180 }, { seconds: 10, day: 3, month: 90 }, { seconds: 15, day: 2, month: 60 }, { seconds: 30, day: 1, month: 30 }]

const never = () => () => {}
/** A mouse, and not the width: the window can be narrow beside FoscamVMS. Null until the browser can say. */
const useIsPc = () => useSyncExternalStore(never, () => matchMedia('(pointer: fine)').matches, () => null)

function Page() {
  const isPc = useIsPc()
  const { steg, hvert = 15 } = Route.useSearch()
  const slip = useMarkSlip()
  const isHelpOn = useHelp()
  const step = steg ?? (isPc ? 1 : undefined)
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current !== undefined && shown.current !== step) toTitle() // not when the page opens
    shown.current = step
  }, [step])

  const back = { to: '/kamera', label: 'Koble til kamera' } as const
  if (!step) {
    if (isPc !== false) return <Frame back={back}>{null}</Frame> // nobody knows yet which of the two pages it is
    return (
      <Live back={back} right={<Ask place="pc" />} onGone={toTitle} foot={() => <Link to="/kamera/pc" search={{ steg: 1 }} className="lv-btn lv-bare">Vis stegene her</Link>} head={<>
        <h1 className="lv-say" tabIndex={-1}>Bruk en PC</h1>
        <p>Åpne denne adressen på PC-en:</p>
        <p className="lv-address">{location.host}/kamera/pc</p>
        <p>Er den ikke med, slipper du den inn fra «Hvem er med» på Gården. Så kommer stegene ett for ett.</p>
      </>} />
    )
  }
  const head = <div><p id="step-of" className="lv-muted lv-small">Steg {step} av {STEPS.length}</p><h1 className="lv-say" tabIndex={-1} aria-describedby="step-of">{STEPS[step - 1]}</h1></div>
  const place = `pc-${step}` as PlaceId
  const ask = <Ask key={place} place={place} />
  const ways = <>
    <nav className="lv-two lv-equal" aria-label="Steg">
      {step > 1 ? <Link to="/kamera/pc" search={(now) => ({ ...now, steg: step - 1 })} className="lv-btn">Forrige</Link> : <Link to="/kamera" className="lv-btn">Avbryt</Link>}
      {step < STEPS.length && <Link to="/kamera/pc" search={(now) => ({ ...now, steg: step + 1 })} className="lv-btn lv-main">Neste</Link>}
    </nav>
    {/* Its room is there until it is known whether there is anybody to show it to: else it would move the buttons over it. */}
    {isHelpOn !== false && <Link to="/skjermen" hash={place} className={isHelpOn ? 'lv-btn lv-bare' : 'lv-btn lv-bare he-hidden'}>Vis meg skjermen</Link>}
  </>
  if (step === STEPS.length) {
    return (
      <Live back={back} right={ask} onGone={toTitle} foot={() => ways}
        head={<>{head}<p>Start kameraet på nytt: <b>Device Settings → System → Reboot</b>. Gå så gjennom bingen, så noe rører seg.</p></>}
        untilLogin={<>Se etter skrivefeil i <b>FTP server</b> og <b>Username</b>. <b>Mode</b> skal være <b>PASV</b>, og <b>Port</b> <b>21</b>.</>} />
    )
  }
  return (
    <Frame back={back} right={ask} foot={<>{slip}{ways}</>}>
      <div className="lv-body" key={step}>
        {head}
        {step === 1 && <Position />}
        {step === 2 && <Ftp onGone={toTitle} />}
        {step === 3 && <Motion />}
        {step === 4 && <Snapshot every={hvert} />}
      </div>
    </Frame>
  )
}

const Path = ({ children }: { children: string }) => <p><b>Device Settings → {children}</b></p>

const Position = () => (
  <div className="lv-step">
    <p>Ingen av stegene er prøvd på et ekte SD4 ennå. Vi spør aldri om passordet til kameraet.</p>
    <p>Åpne kameraet i <b>FoscamVMS</b> (foscam.com/vms). Snu med pilene og zoom med <b>+</b> og <b>−</b> ved <b>Focus</b>, til hele bingen synes.</p>
    <p>Trykk <b>+</b> ved <b>Preset</b>, og skriv navnet:</p>
    <Values of={[['Preset', 'binge']]} />
    <p>Trykk ikonet med tre streker under kameraet i <b>Device List</b>, så <b>Setup</b>.</p>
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
    <div className="lv-step">
      <Path>Network → FTP</Path>
      <div className="lv-account">
        {typeof said === 'object'
          ? <Values of={[['FTP server', said.server], ['Port', String(said.port)], ['Mode', 'PASV'], ['Username', said.user], ['Password', said.password]]} />
          : <p role="status">{said === 'asking' ? 'Henter verdiene' : 'Får ikke kontakt med Lammevakt'}</p>}
        {said === 'silent' && <Retry ask={ask} onGone={onGone} />}
      </div>
      <p>Passordet kan bare brukes til å sende bilder til oss. Det er ikke kameraets eget.</p>
      <p>Trykk <b>Save</b>, så <b>Test</b>. Godtar ikke kameraet servernavnet, stopp og si fra til oss.</p>
    </div>
  )
}

const Motion = () => (
  <div className="lv-step">
    <p>Bruker du varsler eller opptak, spør oss først.</p>
    <p>I Foscam-appen: <b>More Function → Motion Detection</b>. Velg <b>Motion detection</b>, ikke <b>Device-side Human Detection</b>.</p>
    <Path>Detector → Motion Detection</Path>
    <p><b>Detection switch</b>: <b>On</b>. <b>Set detection area</b>: hele bingen, ikke porten.</p>
    <Values of={[['Sensitivity', 'High'], ['Trigger interval', '5s'], ['Snap interval', '5s']]} />
    <p><b>Action</b>: slå av <b>Camera sound</b>, <b>PC sound</b>, <b>Record</b>, <b>Take snapshot</b>, <b>Send email</b> og <b>Push message</b>. <b>Schedule</b>: trykk <b>All</b>, så <b>Save</b>.</p>
    <p><b>Detector → Sound Detection</b>: slå av <b>Record</b> og <b>Take snapshot</b>, så <b>Save</b>.</p>
  </div>
)

function Snapshot({ every }: { every: number }) {
  const navigate = Route.useNavigate()
  const { day, month } = DATA.find(({ seconds }) => seconds === every)!
  return (
    <div className="lv-step">
      <p id="every">Et bilde hvert</p>
      <div className="lv-intervals" role="group" aria-labelledby="every">
        {DATA.map(({ seconds }) => (
          <button key={seconds} type="button" className="lv-btn" aria-pressed={seconds === every} onClick={() => navigate({ search: (now) => ({ ...now, hvert: seconds }), replace: true, resetScroll: false })}>{seconds} sek</button>
        ))}
      </div>
      <p className="lv-small" role="status">Rundt {day} GB i døgnet, {month} GB på 30 dager. Et anslag.</p>
      <Path>Video → Snapshot</Path>
      <p>Slå på <b>Enable timing to capture</b>.</p>
      <Values of={[['Manual snap quality', 'Medium'], ['Pictures save to', 'FTP'], ['Capture interval', String(every)]]} />
      <p>Trykk <b>All</b> under <b>Schedule</b>, så <b>Save</b>.</p>
      <p>Si fra til familie og avløsere at kameraet tar bilder.</p>
    </div>
  )
}

/** What goes into the camera's fields: the field's name in FoscamVMS and our value. Only the last one copied says so, since the clipboard holds one. */
function Values({ of }: { of: [string, string][] }) {
  const [last, setLast] = useState<{ value: string; name: string; word: 'Kopiert' | 'Ikke kopiert' } | null>(null)
  const back = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(back.current), [])

  async function copy(name: string, value: string) {
    const went = await Promise.resolve().then(() => navigator.clipboard.writeText(value)).then(() => true, () => false)
    clearTimeout(back.current)
    setLast({ name, value, word: went ? 'Kopiert' : 'Ikke kopiert' })
    back.current = setTimeout(() => setLast(null), 2_000)
  }
  return (
    <ul className="lv-glass lv-rows">
      {of.map(([name, value]) => {
        const said = last?.name === name && last.value === value && last.word // another interval is not copied yet
        return (
          <li key={name} className="lv-row">
            <span><b>{value}</b><small>{name}</small></span>
            <button type="button" className="lv-word" aria-label={`${said || 'Kopier'} ${name}`} onClick={() => copy(name, value)}>{said || 'Kopier'}</button>
            <span className="heard" role="status">{said}</span>
          </li>
        )
      })}
    </ul>
  )
}
