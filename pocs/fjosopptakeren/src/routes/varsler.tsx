import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { confirmAlerts, sendTest, turnOff, turnOn, type Hindrance } from '../alerts'
import { newest } from '../api'
import { LIGHT, shine } from '../EdgeLight'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { useMarkSlip } from '../MarkButtons'
import { tick } from '../parts'
import { unhurried } from '../Retry'
import { PATIENCE, timeOf } from '../times'
import { useAlerts } from '../useAlerts'
import { toTitle } from '../usePassOn'
import { Way } from '../way'

export const Route = createFileRoute('/varsler')({ component: Alerts, head: () => ({ meta: [{ title: 'Varsler, Lammevakt' }] }) })

/** How long a test may be on its way before the page says that it has not come. */
const LATE = 30_000

/** `at`: when the app said that it was sent. */
type Test = { id: string; state: 'sending' | 'sent' | 'late' | 'failed'; at: number }

function Alerts() {
  const { on, device, hindrance, test: shown } = useAlerts()
  const [minutes, setMinutes] = useState<number | null>() // null: the receiver sends none
  const [turning, setTurning] = useState<'working' | 'dismissed' | 'failed'>()
  const [test, setTest] = useState<Test>()
  const mine = useRef<string>(undefined) // the last test, for an answer that comes late
  const slip = useMarkSlip()

  useEffect(() => {
    confirmAlerts()
    newest({ signal: AbortSignal.timeout(PATIENCE + 1_000) }).then((said) => setMinutes(said.alertMinutes), () => {})
  }, [])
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
      sendOne()
    } catch {
      setTurning('failed')
    }
  }

  function stop() {
    mine.current = undefined
    setTest(undefined)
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
    <Frame back={{ to: '/garden', label: 'Gården' }} tab="/garden" foot={<>
      {slip}
      {on && <button className="lv-btn" type="button" aria-disabled={isSending} onClick={() => isSending || sendOne()}>{isSending ? 'Sender' : 'Prøv varselet'}</button>}
      {on && <button className="lv-btn lv-bare" type="button" onClick={stop}>Slå av varsler</button>}
      {on === false && isAble && <button className="lv-btn lv-main" type="button" aria-disabled={turning === 'working'} onClick={start}>{turning === 'working' ? 'Slår på' : 'Slå på varsler'}</button>}
    </>}>
      <div className="lv-body">
        {on === undefined ? <h1 className="lv-say" tabIndex={-1}>Varsler</h1> : <>
          <h1 className="lv-say" tabIndex={-1}>{!on ? 'Varsler er av.' : isSet ? 'Varsler er på.' : 'Varsler kommer ikke ennå.'}</h1>
          <p className="lv-muted">
            {isAble && !isSet ? 'Lammevakt varsler ikke ennå når bildene stopper. Maskinen som tar imot bildene, må settes opp først.'
              : on ? `Denne ${device} får ett varsel når det ikke har kommet bilder på ${forHow}, og ett når de er tilbake.`
              : hindrance ? WHY[hindrance](device)
              : `Slå dem på, så får denne ${device} ett varsel når det ikke har kommet bilder på ${forHow}, og ett når de er tilbake.`}
          </p>
          {!isAble && STEPS[hindrance!] && <ol className="lv-glass lv-rows ac-steps">{STEPS[hindrance!]!.map((step, i) => <li className="lv-row" key={i}><span>{step}</span></li>)}</ol>}
          <p className="lv-said" role="status">{says}</p>
          <Way className="lv-slip lv-small" to="/se-en-natt"><span><b>Lammevakt leter ikke etter lam ennå</b><small>Se en natt slik det blir</small></span>{chevronRight}</Way>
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
