import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { confirmAlerts, myAddress, sendTest, turnOff, turnOn, type Hindrance } from '../alerts'
import { alertChoices, chooseAlerts, newest, silentNumbers, testEmergency, type AlertSettings, type Looking } from '../api'
import { Ask } from '../Ask'
import { LIGHT, shine } from '../EdgeLight'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { tick } from '../parts'
import { Retry, unhurried } from '../Retry'
import { AlertChoices, AlertsMore, ChoicesWait, type Choice } from '../screens/AlertChoices'
import { perNight } from '../silentTest'
import { PATIENCE, timeOf } from '../times'
import { useAlerts } from '../useAlerts'
import { Words } from '../Words'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/varsler')({ component: Alerts, head: () => ({ meta: [{ title: 'Varsler, Lammevakt' }] }) })

/** How long a test may be on its way before the page says that it has not come. */
const LATE = 30_000

/** `at`: when the app said that it was sent. */
type Test = { id: string; state: 'sending' | 'sent' | 'late' | 'failed'; at: number }

function Alerts() {
  const { on, device, hindrance, test: shown } = useAlerts()
  const [minutes, setMinutes] = useState<number | null>() // null: the receiver sends none
  const [looking, setLooking] = useState<Looking | null>(null)
  const [turning, setTurning] = useState<'working' | 'dismissed' | 'failed'>()
  const [test, setTest] = useState<Test>()
  const [isNew, setNew] = useState(false) // they were turned on here, just now
  const mine = useRef<string>(undefined) // the last test, for an answer that comes late
  const slip = useMarkSlip()

  useEffect(() => {
    newest({ signal: AbortSignal.timeout(PATIENCE + 1_000) }).then((said) => { setMinutes(said.alertMinutes); setLooking(said.looking) }, () => {})
  }, [])
  const choices = useChoices(on)
  // When the page opens, and when the button that had the focus has gone.
  useEffect(() => {
    if (document.activeElement === document.body) toTitle()
  }, [on, hindrance])

  const came = test && shown?.id === test.id ? shown.shownAt : undefined // it may come before the app's own answer
  const isWaiting = test?.state === 'sent' && !came
  useEffect(() => {
    if (!isWaiting) return
    const timer = setTimeout(() => setTest((now) => now && { ...now, state: 'late' }), LATE)
    return () => clearTimeout(timer)
  }, [isWaiting, test?.id])

  async function sendOne() {
    const id = (mine.current = crypto.randomUUID())
    const say = (state: Test['state']) => { if (mine.current === id) setTest({ id, state, at: Date.now() }) }
    say('sending')
    await unhurried(sendTest(id)).then(() => say('sent'), () => say('failed'))
  }

  async function start() {
    if (turning === 'working') return
    setTurning('working')
    try {
      const said = await unhurried(turnOn())
      setTurning(said === 'dismissed' ? said : undefined)
      if (said !== 'on') return // blocked: the page reads the phone again below
      shine(LIGHT.alertsOn)
      setNew(true)
      sendOne()
    } catch {
      setTurning('failed')
    }
  }

  function stop() {
    mine.current = undefined
    setTest(undefined)
    setNew(false)
    turnOff().then(toTitle)
  }

  const isSending = test?.state === 'sending' && !came
  let says: ReactNode
  if (on && test) {
    if (came) says = <>{tick}Prøvevarsel kom {timeOf(came)}</>
    else if (isSending) says = 'Sender prøvevarsel'
    else if (test.state === 'sent') says = `Prøvevarsel sendt ${timeOf(test.at)}`
    else if (test.state === 'late') says = `Sendt ${timeOf(test.at)}, men ikke kommet ennå.`
    else says = 'Ikke sendt. Får ikke kontakt med Lammevakt.'
  } else if (!on && turning === 'dismissed') says = `Ikke slått på. ${capital(device)} har ikke fått lov ennå.`
  else if (!on && turning === 'failed') says = 'Ikke slått på. Får ikke kontakt med Lammevakt.'

  const forHow = minutes === undefined ? 'en stund' : `${minutes}\u00a0min`
  const isAble = on || !hindrance
  const isSet = minutes !== null
  return (
    <Frame back={{ to: '/garden', label: 'Gården' }} right={on !== undefined && <Ask place={on ? 'varsler' : hindrance ? 'varsler-sperret' : 'varsler-av'} deeds={{ turnOn: start, test: () => isSending || sendOne() }} />} tab="/garden" foot={<>
      {slip}
      {on && <button className="lv-btn" type="button" aria-disabled={isSending} onClick={() => isSending || sendOne()}>{isSending ? 'Sender' : 'Prøv varselet'}</button>}
      {on && <button className="lv-btn lv-bare" type="button" onClick={stop}>Slå av varsler</button>}
      {on === false && isAble && <button className="lv-btn lv-main" type="button" aria-disabled={turning === 'working'} onClick={start}>{turning === 'working' ? 'Slår på' : 'Slå på varsler'}</button>}
    </>}>
      <div className="lv-body">
        {on === undefined ? <h1 className="lv-say" tabIndex={-1}>Varsler</h1> : <>
          <h1 className="lv-say" tabIndex={-1}>{!on ? 'Varsler er av.' : isSet ? <Words key={`${isNew}`} isStill={!isNew}>Varsler er på.</Words> : 'Varsler kommer ikke ennå.'}</h1>
          <p className="lv-muted">
            {isAble && !isSet ? 'Lammevakt varsler ikke ennå når bildene stopper. Maskinen som tar imot bildene, må settes opp først.'
              : on ? undefined
              : hindrance ? WHY[hindrance](device)
              : `Slå dem på, så får denne ${device} varsel når en grense er nær, og når det ikke har kommet bilder på ${forHow}.`}
          </p>
          {!isAble && STEPS[hindrance!] && <ol className="lv-glass lv-rows ac-steps">{STEPS[hindrance!]!.map((step, i) => <li className="lv-row" key={i}><span>{step}</span></li>)}</ol>}
          {(on || choices.settings) && <ChoicesWait>{choices.isSilent ? <><p className="lv-muted" role="status">Får ikke hentet valgene.</p><Retry ask={choices.again} onGone={toTitle} /></> : choices.settings && <>
            {on && <AlertChoices
              on={{ lambs: true, limits: true, blind: true, ...choices.settings.phone, again: choices.settings.again }} isLooking={looking !== null} areLambsTold={choices.settings.lambAlerts} minutes={minutes ?? 10}
              next={choices.settings.next && (choices.settings.next.me ? 'deg' : choices.settings.next.name)} busy={choices.busy} onChoose={choices.choose}
            />}
            {choices.failed && <p className="lv-said" role="status">Ikke lagret. Får ikke kontakt med Lammevakt.</p>}
            <AlertsMore found={choices.found} emergency={choices.settings.emergency} tested={choices.tested} onTest={choices.test} />
          </>}</ChoicesWait>}
          <p className="lv-said" role="status">{says}</p>
          {isAble && <>
            <h2 className="lv-h3">Når du ikke hører varselet</h2>
            <ul className="lv-glass lv-rows">
              <li className="lv-row"><span><b>{capital(device)} er på lydløs eller Ikke forstyrr</b>{on && <small>iPhone: slipp Lammevakt gjennom under Fokus</small>}</span></li>
              <li className="lv-row"><span><b>Lammevakt selv er nede</b><small>Da sier Fjøset fra når du åpner den</small></span></li>
            </ul>
          </>}
        </>}
      </div>
    </Frame>
  )
}

/** What is chosen on «Varsler», and how the silent test stands. Asked when the page opens, and again when alerts are turned on or off. */
function useChoices(on: boolean | undefined) {
  const [settings, setSettings] = useState<AlertSettings>()
  const [isSilent, setSilent] = useState(false)
  const [found, setFound] = useState('\u00a0')
  const [busy, setBusy] = useState<Choice>()
  const [failed, setFailed] = useState(false)
  const [tested, setTested] = useState<string>()
  const wait = () => ({ signal: AbortSignal.timeout(3 * PATIENCE) }) // the database may have to wake

  async function again() {
    try {
      await confirmAlerts() // the app may have lost the phone
      setSettings(await alertChoices({ data: { endpoint: await myAddress() }, ...wait() }))
      setSilent(false)
    } catch {
      setSilent(true)
    }
  }
  useEffect(() => { if (on !== undefined) again() }, [on])
  useEffect(() => {
    silentNumbers(wait()).then(({ found, lambs, nights, isEnough, falseANight, on, lambAlerts }) => setFound(
      !lambs ? (on || nights ? 'Ingen lam merket ennå' : 'Ikke begynt ennå') : `${found} av ${lambs}. ${(isEnough || lambAlerts) && falseANight !== undefined ? `${perNight(falseANight)} falske per natt` : 'Prøven er ikke ferdig'}`,
    ), () => setFound('Får ikke hentet tallene'))
  }, [])

  async function choose(what: Choice, isOn: boolean) {
    if (busy || !settings) return
    setBusy(what)
    setFailed(false)
    const before = settings
    setSettings({ ...settings, ...(what === 'again' ? { again: isOn } : { phone: { lambs: true, limits: true, blind: true, ...settings.phone, [what]: isOn } }) }) // at once, and back when it isn't stored
    try {
      setSettings(await chooseAlerts({ data: { endpoint: (await myAddress())!, what, on: isOn }, ...wait() }))
    } catch {
      setSettings(before)
      setFailed(true)
    }
    setBusy(undefined)
  }
  async function test() {
    setTested('Sender')
    const { sent } = await unhurried(testEmergency(wait())).catch(() => ({ sent: false }))
    setTested(sent ? `Prøve sendt ${timeOf(Date.now())}. Bekreft den i Pushover.` : 'Prøven er ikke sendt.')
  }
  return { settings, isSilent, found, busy, failed, tested, again, choose, test }
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

const WHY: Record<Hindrance, (device: string) => string> = {
  blocked: (device) => `${capital(device)} har sperret varsler fra Lammevakt.`,
  home: () => 'iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.',
  old: () => 'iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.',
  none: () => 'Denne nettleseren kan ikke få varsler.',
}

// Debt: the steps for one that is blocked are an iPhone's, whatever this is.
const STEPS: Partial<Record<Hindrance, ReactNode[]>> = {
  blocked: [
    <>Åpne <strong>Innstillinger</strong> på telefonen</>,
    <>Velg <strong>Varslinger</strong>, så <strong>Lammevakt</strong></>,
    <>Slå på <strong>Tillat varslinger</strong></>,
  ],
  home: [
    <>Trykk <strong>Del</strong>. Ser du den ikke, åpne menyen i Safari først.</>,
    <>Velg <strong>Legg til på Hjem-skjermen</strong></>,
    <>Slå på <strong>Åpne som nettapp</strong> hvis den vises, og trykk <strong>Legg til</strong></>,
    <>Åpne <strong>Lammevakt</strong> derfra, og slå på varsler</>,
  ],
}
