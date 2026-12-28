import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { isPc } from '../access'
import css from '../access.css?url'
import { alertsNow, check, lastTest, limitOfAlerts, sendTestAlert, turnOff, turnOn, type Alerts, type Test } from '../alerts'
import { EdgeLight, LIGHT } from '../EdgeLight'
import { Frame } from '../Frame'
import { chevronRight } from '../icon'
import { tick } from '../parts'
import { unhurried } from '../Retry'
import { clockTime } from '../times'
import { Way } from '../way'
import { Heading } from '../WayIn'

/** «Varsler»: whether this phone gets alerts, a test of it, and when it can't. */
export const Route = createFileRoute('/varsler')({
  head: () => ({ meta: [{ title: 'Varsler, Lammevakt' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: AlertsPage,
})

/** A test that has not come by then may be on its way still, but the farmer should know. */
const LATE = 30_000

/** What the page can do nothing about, and what the farmer can. */
const CANT: Record<Exclude<Alerts, 'on' | 'off' | 'blocked'>, [string, ReactNode[]]> = {
  safari: ['iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.', [<>Trykk <b>Del</b> i Safari</>, <>Velg <b>Legg til på Hjem-skjermen</b></>, <>Slå på <b>Åpne som nettapp</b> hvis den vises</>, <>Åpne <b>Lammevakt</b> derfra</>]],
  old: ['iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.', []],
  none: ['Denne nettleseren kan ikke få varsler.', []],
}
const BLOCKED: Record<'pc' | 'phone', [string, ReactNode[]]> = {
  phone: ['Telefonen har sperret varsler fra Lammevakt.', [<>Åpne <b>Innstillinger</b> på telefonen</>, <>Velg <b>Varslinger</b>, så <b>Lammevakt</b></>, <>Slå på <b>Tillat varslinger</b></>]],
  pc: ['Nettleseren har sperret varsler fra Lammevakt.', [<>Åpne nettleserens <b>innstillinger</b> for denne siden</>, <>Slå på <b>Varsler</b></>, <>Last siden på nytt</>]],
}

type Doing = 'on' | 'off' | 'test' | undefined

function AlertsPage() {
  const [alerts, setAlerts] = useState<Alerts>() // not known until the phone has been read
  const [limit, setLimit] = useState<number | null>() // null: no alert comes when the pictures stop
  const [doing, setDoing] = useState<Doing>()
  const [failed, setFailed] = useState<string>()
  const [test, setTest] = useState<Test>()
  const [isLit, setLit] = useState(false)
  const [now, setNow] = useState(0)

  const look = () => alertsNow().catch((): Alerts => 'none').then(setAlerts)
  useEffect(() => {
    const read = () => {
      if (document.hidden) return
      void look()
      void check(0).then(look)
      void lastTest().then(setTest)
      setNow(Date.now())
      limitOfAlerts({ signal: AbortSignal.timeout(6_000) }).then(setLimit, () => {})
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])

  // The service worker says when the test has come. A phone may keep the word back, so the page looks for itself too.
  const waits = !!test && !test.cameAt
  useEffect(() => {
    if (!waits) return
    const read = () => void lastTest().then((last) => { setNow(Date.now()); if (last?.cameAt) setTest(last) })
    const { serviceWorker } = navigator
    serviceWorker?.addEventListener('message', read)
    const timer = setInterval(read, 1_000)
    return () => {
      serviceWorker?.removeEventListener('message', read)
      clearInterval(timer)
    }
  }, [waits])

  useEffect(() => {
    if (!isLit) return
    const out = setTimeout(() => setLit(false), LIGHT.alertsOn)
    return () => clearTimeout(out)
  }, [isLit])

  async function tryIt() {
    setDoing('test')
    setFailed(undefined)
    try {
      const sent = await unhurried(sendTestAlert())
      setNow(Date.now())
      setTest(sent)
    } catch {
      setFailed('Ikke sendt. Får ikke kontakt med Lammevakt.')
      void look() // it may have ended for good
    }
    setDoing(undefined)
  }

  async function on() {
    setDoing('on')
    setFailed(undefined)
    let isOn = false
    try {
      isOn = await unhurried(turnOn())
      if (!isOn) setFailed(`Ikke slått på. ${isPc() ? 'PC-en' : 'Telefonen'} har ikke fått lov ennå.`)
    } catch {
      setFailed('Ikke slått på. Får ikke kontakt med Lammevakt.')
    }
    setDoing(undefined)
    if (!isOn) return look()
    setAlerts('on')
    setLit(true)
    await tryIt()
  }

  async function off() {
    setDoing('off')
    setFailed(undefined)
    try {
      await unhurried(turnOff())
      setAlerts('off')
    } catch {
      setFailed('Ikke slått av. Får ikke kontakt med Lammevakt.')
    }
    setDoing(undefined)
  }

  const tap = (what: () => Promise<unknown>) => () => { if (!doing) void what() }
  const isOn = alerts === 'on'
  const pc = alerts !== undefined && isPc() // the server doesn't know
  const phone = pc ? 'denne PC-en' : 'denne telefonen'
  const cant = alerts === 'blocked' ? BLOCKED[pc ? 'pc' : 'phone'] : alerts && alerts !== 'on' && alerts !== 'off' ? CANT[alerts] : undefined
  const about = `ett varsel når det ikke har kommet bilder på ${limit ? `${limit} min` : 'en stund'}, og ett når de er tilbake.`
  const time = (at: number) => clockTime(at, now - at)
  const said = doing === 'test' ? 'Sender prøvevarsel'
    : failed ?? (!isOn || !test ? '' : test.cameAt ? `Prøvevarsel kom ${time(test.cameAt)}`
      : now - test.sentAt < LATE ? `Prøvevarsel sendt ${time(test.sentAt)}` : `Sendt ${time(test.sentAt)}, men ikke kommet ennå.`)
  const foot = isOn ? (
    <>
      <button key="test" className="lv-btn" type="button" aria-disabled={!!doing} onClick={tap(tryIt)}>Prøv varselet</button>
      <button key="off" className="lv-btn lv-bare" type="button" aria-disabled={!!doing} onClick={tap(off)}>{doing === 'off' ? 'Slår av' : 'Slå av varsler'}</button>
    </>
  ) : <button key="on" className="lv-btn lv-main" type="button" aria-disabled={!!doing} onClick={tap(on)}>{doing === 'on' ? 'Slår på' : 'Slå på varsler'}</button>

  return (
    <div className="lv-app">
      <Frame title="Varsler" back={{ to: '/garden', label: 'Gården' }} tab="/garden" foot={alerts === undefined || cant ? undefined : foot}>
        {alerts !== undefined && (
          <div className="lv-body" style={{ paddingTop: 4 }}>
            <Heading key={isOn ? 'on' : 'off'}>Varsler er {isOn ? 'på' : 'av'}.</Heading>
            {cant ? (
              <>
                <p className="lv-muted">{cant[0]}</p>
                {cant[1].length > 0 && <ol className="lv-glass lv-numbered">{cant[1].map((step, i) => <li key={i}><i aria-hidden="true">{i + 1}</i><span>{step}</span></li>)}</ol>}
              </>
            ) : (
              <p className="lv-muted">
                {limit === null ? 'Lammevakt varsler ikke ennå når bildene stopper. Maskinen som tar imot bildene, må settes opp først.'
                  : isOn ? `${phone[0].toUpperCase()}${phone.slice(1)} får ${about}` : `Slå dem på, så får ${phone} ${about}`}
              </p>
            )}
            <p className="lv-small lv-said" role="status">{said && isOn && !doing && !failed && test?.cameAt ? tick : null}<span>{said}</span></p>
            <Way className="lv-slip" to="/se-en-natt"><span>Lammevakt leter ikke etter lam ennå<small>Se en natt slik det blir</small></span>{chevronRight}</Way>
            {!cant && (
              <>
                <h3 className="lv-h3">Når du ikke hører varselet</h3>
                <ul className="lv-glass lv-rows">
                  <li><div className="lv-row"><span><b>Telefonen er på lydløs eller Ikke forstyrr</b>{isOn && <small>iPhone: slipp Lammevakt gjennom under Fokus</small>}</span></div></li>
                  <li><div className="lv-row"><span><b>Lammevakt selv er nede</b><small>Da sier Fjøset fra når du åpner den</small></span></div></li>
                </ul>
              </>
            )}
          </div>
        )}
      </Frame>
      {isLit && <EdgeLight ms={LIGHT.alertsOn} />}
    </div>
  )
}
