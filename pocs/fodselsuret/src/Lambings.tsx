import { useRouter } from '@tanstack/react-router'
import { Fragment, startTransition, useEffect, useOptimistic, useRef, useState } from 'react'
import { finish, inTime, list, start, waterBag } from './api'
import { clockTime, duration, reading, runningClock, startTime, type Step } from './clock'
import { Icon } from './Icon'
import { NAME_LENGTH } from './name'

type List = NonNullable<Awaited<ReturnType<typeof list>>>
type Lambing = List['lambings'][number]
type Finished = Lambing & { finishedAt: number }

const QUIET = 600 // ms after a change where a tap may be meant for what was there before
const named = (lambing: Lambing) => lambing.name || 'Uten navn'
const CHECK = 'M5 12.5l4.5 4.5L19 7.5'
/** Once more, for the time: the answer may be all that was lost. */
const twice = <T,>(ask: () => Promise<T>) => ask().catch(ask)

/** The ongoing lambings and their clocks. Holds its own list, so losing contact never takes the clocks away. */
export function Lambings({ first }: { first: List & { arrivedAt?: number } }) {
  const router = useRouter()
  const [lambings, setLambings] = useState(first.lambings)
  const [finished, setFinished] = useState<Finished[]>([]) // here, since the last start
  const [changed, setChanged] = useState<{ id: number; by: 'start' | 'step' | 'finish' }>() // the last change made here
  const [now, setNow] = useState(first.now)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useOptimistic<string | null>(null) // shows at once and ends with the action
  const isSaving = useRef(false)
  const newest = useRef(first.now)
  const phoneIsBehind = useRef(0) // ms between the phone's clock and the server's
  const quietUntil = useRef(0) // for taps on the list
  const nextStartFrom = useRef(0)
  const unanswered = useRef<{ key: string; name: string }>(undefined) // the start we don't know the fate of

  const tick = () => setNow(Date.now() + phoneIsBehind.current)

  function show(next: List | null, askedAt: number) {
    if (!next) return void router.invalidate() // the farm's code is new: back to the code screen
    if (next.now < newest.current) return // a slow, older answer never wins
    newest.current = next.now
    // The server read its clock somewhere between the question and the answer. What we know changes only
    // when that rules it out, so a slow answer never makes the clocks late.
    phoneIsBehind.current = Math.min(next.now - askedAt, Math.max(next.now - Date.now(), phoneIsBehind.current))
    quietUntil.current = Date.now() + QUIET
    tick()
    setLambings(next.lambings)
    const started = next.lambings.find((lambing) => lambing.key === unanswered.current?.key)
    if (!started) return
    unanswered.current = undefined
    setFinished([])
    setChanged({ id: started.id, by: 'start' })
    setTyped('')
  }

  async function refresh() {
    const askedAt = Date.now()
    const next = await list(inTime()).catch(() => undefined)
    if (next === undefined) return
    show(next, askedAt)
    const row = document.activeElement?.closest('.lv-lamb')
    if (row && !next?.lambings.some((lambing) => row.id === `lambing-${lambing.id}`)) document.querySelector('h1')?.focus({ preventScroll: true })
    return next
  }

  useEffect(() => {
    // A list that came with the page arrived when the page did, before the scripts that run this.
    const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    phoneIsBehind.current = first.now - (first.arrivedAt ?? (page ? performance.timeOrigin + page.responseStart : Date.now()))
    quietUntil.current = Date.now() + QUIET
    tick()
    const onShown = () => {
      if (document.visibilityState === 'hidden') return
      tick()
      refresh()
    }
    const timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', onShown)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShown)
    }
  }, [])

  useEffect(() => {
    const row = changed && document.getElementById(`lambing-${changed.id}`)
    if (!row) return
    if (changed.by !== 'start' && !row.contains(document.activeElement)) row.focus({ preventScroll: true }) // «Ferdig» is gone, and Safari never focuses a tapped button
    if (changed.by === 'finish') return
    row.scrollIntoView({ block: changed.by === 'start' ? 'center' : 'nearest' })
    // By hand, so the tone starts over on a second change, and is gone before a later one moves the row.
    const settle = () => row.classList.remove('new')
    row.classList.add('new')
    row.addEventListener('animationend', settle)
    return () => {
      row.removeEventListener('animationend', settle)
      settle()
    }
  }, [changed])

  /** One save at a time. When it fails, nothing changes but what the server says. */
  async function save(what: string, run: () => Promise<void>) {
    if (isSaving.current) return
    isSaving.current = true
    setSaving(what)
    await run().catch(refresh)
    isSaving.current = false
  }

  function onStart(form: FormData) {
    const name = String(form.get('name'))
    setTyped(name) // React empties the form after an action: this is what it goes back to
    if (Date.now() < nextStartFrom.current) return
    return save('start', async () => {
      if (unanswered.current?.name !== name) unanswered.current = { key: crypto.randomUUID(), name }
      const askedAt = Date.now()
      const answer = await start({ data: unanswered.current, ...inTime() })
      nextStartFrom.current = Date.now() + QUIET
      show(answer, askedAt)
      unanswered.current = undefined
    })
  }

  function onWaterBag(lambing: Lambing) {
    if (Date.now() < quietUntil.current) return
    const tap = { id: lambing.id, key: crypto.randomUUID(), at: Date.now() + phoneIsBehind.current }
    startTransition(() =>
      save(`water_bag-${lambing.id}`, async () => {
        const askedAt = Date.now()
        const answered = (answer: List | null) => (show(answer, askedAt), answer)
        // Refused or unanswered, it may be logged all the same: by another phone, or by this tap.
        const next = await twice(() => waterBag({ data: tap, ...inTime() })).then(answered, refresh)
        const steps = next?.lambings.find(({ id }) => id === lambing.id)?.steps
        if (steps?.some(({ kind }) => kind === 'water_bag')) setChanged({ id: lambing.id, by: 'step' })
      }),
    )
  }

  function onFinish(lambing: Lambing) {
    if (Date.now() < quietUntil.current) return
    startTransition(() =>
      save(`finish-${lambing.id}`, async () => {
        const askedAt = Date.now()
        const answer = await twice(() => finish({ data: lambing.id, ...inTime() }))
        show(answer.list, askedAt)
        setFinished((all) => [...all, { ...lambing, finishedAt: answer.at }])
        setChanged({ id: lambing.id, by: 'finish' })
      }),
    )
  }

  const rows: (Lambing | Finished)[] = [...lambings, ...finished].sort((a, b) => runningClock(a.steps).limitAt - runningClock(b.steps).limitAt || a.id - b.id)
  return (
    <>
      <main>
        <h1 className="lv-top" tabIndex={-1} aria-live="polite">{`${lambings.length || 'Ingen'} ${lambings.length === 1 ? 'fødsel' : 'fødsler'} i gang`}</h1>
        {rows.length === 0 && <p className="lv-muted">Skriv søye eller binge nederst, og trykk «Fødsel i gang».</p>}
        <ul>
          {rows.map((row) =>
            'finishedAt' in row ? (
              <li key={row.id} id={`lambing-${row.id}`} className="finished" tabIndex={-1}>
                <span>{named(row)} ferdig {clockTime(row.finishedAt)}</span>
              </li>
            ) : (
              <li key={row.id} id={`lambing-${row.id}`} className="lv-lamb" tabIndex={-1}>
                <div className="head">
                  <div>
                    <h2>{named(row)}</h2> <span className="lv-small lv-muted">startet {startTime(row.steps[0].at, now)}</span>
                  </div>
                  <button
                    className="lv-btn lv-bare" aria-label={`Ferdig, ${named(row)}`} aria-disabled={saving !== null} aria-busy={saving === `finish-${row.id}`}
                    onClick={() => onFinish(row)}
                  >
                    <Icon d={CHECK} />Ferdig
                  </button>
                </div>
                <Clock steps={row.steps} now={now} />
                <div className="lv-steps">
                  <WaterBag lambing={row} waits={saving !== null} busy={saving === `water_bag-${row.id}`} onTap={() => onWaterBag(row)} />
                </div>
              </li>
            ),
          )}
        </ul>
      </main>
      <form className="dock" action={onStart}>
        <div className="lv-dock">
          <input
            name="name" className="lv-field" aria-label="Søye eller binge" placeholder="Søye eller binge" maxLength={NAME_LENGTH}
            defaultValue={typed} readOnly={saving === 'start'} autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint="go"
          />
          <button className="lv-btn lv-main" aria-disabled={saving !== null} aria-busy={saving === 'start'}>Fødsel i gang</button>
        </div>
      </form>
    </>
  )
}

function WaterBag({ lambing, waits, busy, onTap }: { lambing: Lambing; waits: boolean; busy: boolean; onTap: () => void }) {
  const logged = lambing.steps.find((step) => step.kind === 'water_bag')
  const time = logged && clockTime(logged.at)
  return (
    <button
      className={logged ? 'lv-btn lv-tall lv-stack lv-logged' : 'lv-btn lv-tall lv-stack'} aria-label={`Vannblære, ${named(lambing)}${time ? `, ${time}` : ''}`}
      aria-disabled={waits || !!logged} aria-busy={busy} onClick={logged ? undefined : onTap}
    >
      Vannblære{time && <span className="lv-sub"><Icon d={CHECK} size={16} />{time}</span>}
    </button>
  )
}

function Clock({ steps, now }: { steps: Step[]; now: number }) {
  const { past, toLimit, toLimitShare, pastShare, limitName, limitText, fact } = reading(steps, now)
  return (
    <>
      <p className={past ? 'lv-num lv-over' : 'lv-num'}>
        <span className="lv-big">
          {duration(toLimit).map(([n, unit], i) => (
            <Fragment key={unit}>{i > 0 && ' '}{n}<span className="lv-unit"> {unit}</span></Fragment>
          ))}
        </span>{' '}
        <span>{past ? 'over' : 'igjen til'} {limitName}</span>
      </p>
      <p className="lv-facts"><span>{fact}</span> <span className="lv-muted">{limitText}</span></p>
      <div className="lv-limit" aria-hidden="true">
        <span className="lv-la"><span className="lv-fr" style={{ width: `${toLimitShare * 100}%` }} /></span>
        <span className="lv-lb"><span className="lv-fp" style={{ width: `${pastShare * 100}%` }} /></span>
      </div>
    </>
  )
}
