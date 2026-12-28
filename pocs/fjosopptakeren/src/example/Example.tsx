import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { reading, spanOf } from '../clock'
import { EdgeLight, LIGHT } from '../EdgeLight'
import { FootNote, Frame } from '../Frame'
import { Later, Marks, Slip, type MarkKind } from '../parts'
import { Barn } from '../screens/Barn'
import { Farm } from '../screens/Farm'
import { LambAlert, type Alert } from '../screens/LambAlert'
import { Lambing } from '../screens/Lambing'
import { Welcome } from '../screens/Welcome'
import { Sheet } from '../Sheet'
import { calm, Stage, type Move } from '../Stage'
import { Strip } from '../Strip'
import { clockTime, dateOf } from '../times'
import { Ways, type Page, type WayProps } from '../way'
import { ageAt, ALERT_AT, AWAKE_AT, EVENING, isTurned, LAMB_AT, LAMB_FROM, next, type Happened, type Night } from './night'
import { cabin, ewe, eweTurned, eweWithLamb, eweWithTwo } from './pictures'

// Debt: access is a stand-in. Any name gets in, and nothing leaves this page.
// Debt: the lamb is a stand-in. It is always seen at 03:14, by no model.
// Debt: the alert is a stand-in. The lock screen is drawn, and no phone gets a message.
// Debt: the second phone is a stand-in, in the same page as the first.
// Debt: marks and the lambing are kept in memory, and are gone when the page is loaded again.
// Debt: «Natta», «Kameraet», «Varsler» and «Hvem er med» have no page yet.
// Debt: «Se en natt» plays this same night, not the eight steps of M44.

type Phone = 'mine' | 'other'
type View = { page: Page | 'lock'; move: Move; slip?: { id: number; text: string; fact?: string; saving?: boolean; undo?: () => void }; sheet?: 'times' | 'name'; lit?: boolean }
type Event = Happened extends infer One ? (One extends { id: number } ? Omit<One, 'id'> : never) : never

const DEPTH: Partial<Record<Page | 'lock', number>> = { lock: 0, '/': 1, '/natta': 1, '/garden': 1, '/lamming': 2, '/kameraet': 2, '/varsler': 2, '/folk': 2, '/se-en-natt': 2 }
const weekday = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', timeZone: 'Europe/Oslo' })
const dayOf = (at: number) => { const day = weekday.format(at); return `${day[0].toUpperCase()}${day.slice(1)} ${dateOf(at)}` }
const minute = (at: number) => clockTime(at, 0)

/** The time of the story. It goes as fast as the real one, and can hurry on to a later time. */
function useStoryTime() {
  const ahead = useRef(EVENING - Date.now())
  const [now, setNow] = useState(EVENING)
  const hurry = useRef(0)
  const read = useCallback(() => Date.now() + ahead.current, [])
  useEffect(() => {
    const timer = setInterval(() => { if (!hurry.current) setNow(read()) }, 250)
    return () => { clearInterval(timer); cancelAnimationFrame(hurry.current) }
  }, [])
  /** Stands at `to` from here on. */
  const jump = useCallback((to: number) => { cancelAnimationFrame(hurry.current); hurry.current = 0; ahead.current = to - Date.now(); setNow(to) }, [])
  const run = useCallback((to: number, ms: number, then: () => void) => {
    const from = read(), begun = performance.now()
    const step = (time: number) => {
      const part = Math.min(1, (time - begun) / ms)
      if (part === 1) { jump(to); then(); return }
      setNow(from + (to - from) * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2))
      hurry.current = requestAnimationFrame(step)
    }
    hurry.current = requestAnimationFrame(step)
  }, [])
  return { now, read, jump, run }
}

/** The first version of Lammevakt, from the welcome to the lamb, on drawn pictures and with two phones to look at. */
export function Example({ onLeave }: { onLeave?: () => void }) {
  const { now, read, jump, run } = useStoryTime()
  const [log, setLog] = useState<Happened[]>([])
  const [name, setName] = useState('')
  const [stage, setStage] = useState<'out' | 'evening' | 'hurrying' | 'lamb'>('out')
  const [seen, setSeen] = useState<Phone>('mine')
  const [phones, setPhones] = useState<Record<Phone, View>>({ mine: { page: '/', move: 'fade' }, other: { page: 'lock', move: 'fade' } })
  const [light, setLight] = useState<{ phone: Phone; ms: number; id: number }>()
  const [said, say] = useState('')
  const ids = useRef(0)
  const touched = useRef(Date.now())
  const lastSeen = useRef(seen)
  useEffect(() => { lastSeen.current = seen })
  const switching = useRef<ReturnType<typeof setTimeout>>(undefined)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const night = useMemo(() => log.reduce(next, { marks: [] } as Night), [log])
  const { lambing } = night
  const lambs = lambing?.steps.filter((step) => step.kind === 'lamb').length ?? 0
  const clock = lambing && reading(lambing.steps, now)
  const other = name === 'Kari' ? 'Ola' : 'Kari'
  const names = { mine: name, other }

  const later = (what: () => void, ms: number) => { const timer = setTimeout(() => { timers.current.delete(timer); what() }, ms); timers.current.add(timer) }
  const forget = () => { for (const timer of timers.current) clearTimeout(timer); timers.current.clear() }
  useEffect(() => () => { forget(); clearTimeout(switching.current) }, [])

  const change = (phone: Phone, to: Partial<View> | ((view: View) => Partial<View>)) => setPhones((all) => ({ ...all, [phone]: { ...all[phone], ...(typeof to === 'function' ? to(all[phone]) : to) } }))
  const glow = (phone: Phone, ms: number) => setLight((lit) => lit ?? { phone, ms, id: ++ids.current })
  useEffect(() => {
    if (!light) return
    const timer = setTimeout(() => setLight(undefined), light.ms)
    return () => clearTimeout(timer)
  }, [light])

  const happen = (event: Event) => { const id = ++ids.current; setLog((all) => [...all, { ...event, id } as Happened]); return id }
  const takeBack = (id: number) => { setLog((all) => all.filter((one) => one.id !== id)); say('Angret') }

  function go(phone: Phone, page: Page | 'lock', move?: Move) {
    change(phone, (view) => ({ page, sheet: undefined, move: move ?? (DEPTH[page]! > DEPTH[view.page]! ? 'on' : DEPTH[page]! < DEPTH[view.page]! ? 'back' : 'tab') }))
  }

  /** Says what is stored for 9 seconds, with a way back. */
  function slip(phone: Phone, text: string, undo: () => void, fact?: string) {
    const id = ++ids.current
    change(phone, { slip: { id, text, fact, undo: () => { undo(); change(phone, { slip: undefined }) } } })
    say(fact ? `${text}. ${fact}` : text)
    later(() => change(phone, (view) => (view.slip?.id === id ? { slip: undefined } : {})), 9_000)
  }

  function mark(phone: Phone, kind: MarkKind) {
    const at = read(), words = kind === 'helped' ? 'Måtte hjelpe' : lambs ? `Lam ${lambs + 1} født` : 'Lam født'
    const text = `${words} ${minute(at)}`
    change(phone, { slip: { id: ++ids.current, text, saving: true } })
    later(() => {
      const id = happen({ what: 'mark', kind, at, by: names[phone] })
      slip(phone, text, () => takeBack(id))
      glow(phone, LIGHT.stored)
    }, 450)
  }

  function playNight(who = name) {
    if (stage === 'hurrying') return
    clearTimeout(switching.current)
    if (stage === 'lamb') { jump(EVENING); setLog([]) } // once more
    setStage('hurrying')
    setSeen('mine')
    setPhones((all) => ({ mine: { page: 'lock', move: 'lock' }, other: { page: 'lock', move: all.other.page === 'lock' ? 'fade' : 'lock' } }))
    setName(who)
    run(ALERT_AT, calm() ? 60 : 4_200, () => {
      happen({ what: 'seen', from: LAMB_FROM, at: LAMB_AT })
      setStage('lamb')
      say('Nytt lam i fjøset. Kom mellom 03:13 og 03:14.')
    })
  }

  // From the invitation page the story starts at once, and its start is that page.
  useEffect(() => { if (onLeave) playNight('Ola') }, [])

  function restart() {
    if (onLeave) return onLeave()
    forget(); clearTimeout(switching.current); jump(EVENING); setLog([]); setStage('out'); setSeen('mine'); setLight(undefined)
    setPhones({ mine: { page: '/', move: 'fade' }, other: { page: 'lock', move: 'fade' } })
  }

  // Left alone on «Fjøset», the night goes on by itself.
  const waits = stage === 'evening' && seen === 'mine' && phones.mine.page === '/' && !phones.mine.slip
  useEffect(() => {
    if (!waits) return
    touched.current = Date.now()
    const timer = setInterval(() => { if (Date.now() - touched.current > 12_000 && !document.hidden) playNight() }, 500)
    return () => clearInterval(timer)
  }, [waits])

  /** A link in a screen is a step in the story. */
  const Step = useCallback(({ to, ...rest }: WayProps) => <button type="button" {...rest} onClick={() => steps.current(to)} />, [])
  const steps = useRef((_: Page) => {})
  steps.current = (to) => (to === '/se-en-natt' ? playNight() : go(seen, to))

  function openLambing(phone: Phone) {
    if (read() < AWAKE_AT) jump(AWAKE_AT)
    if (!phones[phone].lit && !lambing?.taken) glow(phone, LIGHT.lamb)
    change(phone, { page: '/lamming', move: 'open', lit: true })
  }

  function screen(phone: Phone): ReactNode {
    const view = phones[phone], me = names[phone], them = names[phone === 'mine' ? 'other' : 'mine']
    const shown = view.slip && <Slip text={view.slip.text} fact={view.slip.fact} saving={view.slip.saving} onUndo={view.slip.undo} undoName={`Angre ${view.slip.text}`} />
    const onMark = (kind: MarkKind) => mark(phone, kind)
    const born = night.marks.filter((one) => one.kind === 'lamb' && one.at >= LAMB_FROM).length // they stay in the pen when the lambing is over
    const picture = born > 1 ? eweWithTwo() : born ? eweWithLamb() : isTurned(now) ? eweTurned() : ewe()
    const strip = <Strip now={now} gaps={[]} marks={night.marks.map((one) => one.at)} />

    if (view.page === 'lock') {
      const { taken, givenBack } = lambing ?? {}
      const open = () => openLambing(phone)
      const alerts: Alert[] = lambing ? [
        ...(taken && taken.by !== me ? [{ id: 'taken', title: `${taken.by} tar den`, body: `${lambing.name}. Svarte ${minute(taken.at)}.`, when: 'nå', onOpen: open }] : []),
        ...(givenBack && givenBack !== me ? [{ id: 'given', title: `${givenBack} tar den ikke lenger`, body: 'Ingen tar den nå.', when: 'nå', onOpen: open }] : []),
        { id: 'lamb', title: 'Nytt lam i fjøset', body: `Kom mellom ${minute(LAMB_FROM)} og ${minute(LAMB_AT)}.`, when: (taken && taken.by !== me) || givenBack ? minute(ALERT_AT) : 'nå', onOpen: open },
      ] : []
      return <LambAlert date={dayOf(now)} time={minute(now)} alerts={alerts} onOpen={() => change(phone, { page: '/', move: 'open' })} />
    }
    if (view.page === '/lamming' && lambing && clock) {
      const { taken } = lambing, last = lambing.steps[lambing.steps.length - 1]
      const shownLambs = lambing.steps.map((step, i) => ({ name: `Lam ${i + 1}`, at: minute(step.at) })).slice(-2)
      return (
        <Lambing
          name={lambing.name} picture={picture} lambs={lambs} clock={clock} slip={shown}
          by={last.by ? `Logget av ${last.by}` : 'Sett av Lammevakt'}
          steps={[{ name: 'Pressveer' }, { name: 'Vannblære' }, ...shownLambs]}
          taken={taken && { by: taken.by, at: minute(taken.at), mine: taken.by === me }}
          onTake={() => {
            happen({ what: 'taken', at: read(), by: me })
            glow(phone, LIGHT.stored)
            say(`Du tar den. Svarte ${minute(read())}`)
            // The other phone is on the night table, and the owner has only one: show it.
            if (phones[phone === 'mine' ? 'other' : 'mine'].page === 'lock') switching.current = setTimeout(() => setSeen(phone === 'mine' ? 'other' : 'mine'), 1_900)
          }}
          onGiveBack={() => { clearTimeout(switching.current); happen({ what: 'given back', at: read(), by: me }); say('Angret') }}
          onWrong={last.by ? undefined : () => {
            const id = happen({ what: 'not a lamb' })
            go(phone, '/')
            slip(phone, `Lam ${lambs} er tatt tilbake`, () => { takeBack(id); go(phone, '/lamming') }, 'Det samme lammet kommer ikke igjen')
          }}
          onOpen={() => change(phone, { sheet: 'times' })}
          onDone={() => {
            const at = read(), id = happen({ what: 'finished', at })
            go(phone, '/')
            slip(phone, `Ferdig ${minute(at)}`, () => { takeBack(id); go(phone, '/lamming') })
            glow(phone, LIGHT.stored)
          }}
          onMark={onMark}
        />
      )
    }
    switch (view.page) {
      case '/garden':
        return <Farm camera="Sender" alerts="På for denne telefonen" who={`Du og ${them}`} />
      case '/natta':
        return <Frame title="Natta" tab="/natta" right={<span className="lv-muted">{dateOf(now)}</span>}><div className="lv-body">{strip}<Later>Bildene fra natta kommer i neste versjon.</Later></div></Frame>
      case '/kameraet': case '/varsler': case '/folk': {
        const title = { '/kameraet': 'Kameraet', '/varsler': 'Varsler', '/folk': 'Hvem er med' }[view.page]
        return <Frame title={title} back={{ to: '/garden', label: 'Gården' }} tab="/garden"><div className="lv-body"><h2 className="lv-say">{title}</h2><Later>Denne siden kommer i neste versjon.</Later></div></Frame>
      }
      default:
        return <Barn status={{ state: 'seeing', age: ageAt(now) }} picture={picture} hours={strip} lambing={lambing && clock && { name: lambing.name, clock }} slip={shown} marks={<Marks lambs={lambs} onMark={onMark} />} />
    }
  }

  const view = phones[seen]
  // Taken back or finished on the other phone meanwhile.
  const page = view.page === '/lamming' && !lambing ? '/' : view.page
  const out = stage === 'out'
  return (
    <Ways.Provider value={Step}>
      <FootNote.Provider value="Prøveversjon: tegnede bilder, ingen ekte varsler.">
        <div className="lv-app" onPointerDownCapture={() => { touched.current = Date.now() }} onKeyDownCapture={() => { touched.current = Date.now() }}>
          {!out && (
            <div className="ex-bar" role="group" aria-label="Prøv natta">
              <div className="ex-phones">
                {(['mine', 'other'] as const).map((phone) => (
                  <button key={phone} aria-pressed={seen === phone} onClick={() => { clearTimeout(switching.current); setSeen(phone) }}>{phone === 'mine' ? 'Din telefon' : `${other}s telefon`}</button>
                ))}
              </div>
              {stage === 'lamb'
                ? <button className="ex-next" onClick={restart}>Fra start</button>
                : <button className="ex-next" aria-disabled={stage === 'hurrying'} onClick={() => playNight()}>Til natta</button>}
            </div>
          )}
          <div className="ex-phone">
            <Stage id={out ? 'welcome' : `${seen} ${page}`} move={lastSeen.current === seen ? view.move : 'fade'}>
              {out
                ? <Welcome sky={cabin().src} name={name || 'Ola'} onJoin={(who) => { setName(who); setStage('evening') }} onExample={() => playNight(name || 'Ola')} />
                : <>
                  <div className="lv-fill" inert={!!view.sheet}>{screen(seen)}</div>
                  {view.sheet && lambing && (
                    <Sheet label={lambing.name} onClose={() => change(seen, { sheet: undefined })}>
                      {(close) => view.sheet === 'name'
                        ? <NameForm given={lambing.named ? lambing.name : ''} onSave={(given) => close(() => {
                          const id = happen({ what: 'named', name: given })
                          slip(seen, `Heter nå ${given}`, () => takeBack(id))
                        })} />
                        : <>
                          <div className="lv-pair lv-top-pair"><h2 className="lv-say">{lambing.name}</h2><button className="lv-word" onClick={() => change(seen, { sheet: 'name' })}>{lambing.named ? 'Endre navn' : 'Gi den navn'}</button></div>
                          <ul className="lv-glass lv-rows">
                            {lambing.steps.map((step, i) => <li className="lv-row" key={i}><span><b>Lam {i + 1}</b><small>{step.by ? `Logget av ${step.by}` : 'Sett av Lammevakt'}</small></span><time>{spanOf(step)}</time></li>)}
                          </ul>
                        </>}
                    </Sheet>
                  )}
                </>}
            </Stage>
            {light && light.phone === seen && <EdgeLight key={light.id} ms={light.ms} />}
            <p className="heard" role="status">{said}</p>
          </div>
        </div>
      </FootNote.Provider>
    </Ways.Provider>
  )
}

function NameForm({ given, onSave }: { given: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(given)
  const field = useRef<HTMLInputElement>(null)
  const save = () => (name.trim() ? onSave(name.trim()) : field.current?.focus())
  return (
    <div className="lv-form">
      <label>Søye eller binge
        <input ref={field} className="lv-field" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoComplete="off" autoFocus enterKeyHint="done" onKeyDown={(event) => { if (event.key === 'Enter') save() }} />
      </label>
      <button className="lv-btn lv-main" onClick={save}>Lagre navn</button>
    </div>
  )
}
