import { useRouter } from '@tanstack/react-router'
import { Fragment, startTransition, useEffect, useOptimistic, useRef, useState } from 'react'
import { finish, inTime, list, start } from './api'
import { clockTime, duration, startTime, straining } from './clock'
import { Icon } from './Icon'
import { NAME_LENGTH } from './name'

type List = NonNullable<Awaited<ReturnType<typeof list>>>
type Lambing = List['lambings'][number]
type Finished = Lambing & { finishedAt: number }

const QUIET = 600 // ms after a change where a tap may be meant for what was there before
const named = (lambing: Lambing) => lambing.name || 'Uten navn'
const words = (minutes: number) => duration(minutes).flat().join(' ')

/** The ongoing lambings and their clocks. Holds its own list, so losing contact never takes the clocks away. */
export function Lambings({ first }: { first: List & { arrivedAt?: number } }) {
  const router = useRouter()
  const [lambings, setLambings] = useState(first.lambings)
  const [finished, setFinished] = useState<Finished[]>([]) // here, since the last start
  const [changed, setChanged] = useState<number>() // the lambing last started or finished here
  const [now, setNow] = useState(first.now)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useOptimistic<number | 'start' | null>(null) // shows at once and ends with the action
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
    setChanged(started.id)
    setTyped('')
  }

  async function refresh() {
    const askedAt = Date.now()
    const next = await list(inTime()).catch(() => undefined)
    if (next === undefined) return
    show(next, askedAt)
    const row = document.activeElement?.closest('.lv-lamb')
    if (row && !next?.lambings.some((lambing) => row.id === `lambing-${lambing.id}`)) document.querySelector('h1')?.focus({ preventScroll: true })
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
    const row = document.getElementById(`lambing-${changed}`)
    if (finished.some((f) => f.id === changed)) row?.focus({ preventScroll: true }) // «Ferdig», which had the focus, is gone
    else row?.scrollIntoView({ block: 'center' })
  }, [changed, finished])

  /** One save at a time. When it fails, nothing changes but what the server says. */
  async function save(what: number | 'start', run: () => Promise<void>) {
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

  function onFinish(lambing: Lambing) {
    if (Date.now() < quietUntil.current) return
    startTransition(() =>
      save(lambing.id, async () => {
        const askedAt = Date.now()
        const ask = () => finish({ data: lambing.id, ...inTime() })
        const answer = await ask().catch(ask) // once more, for the time: the answer may be all that was lost
        show(answer.list, askedAt)
        setFinished((all) => [...all, { ...lambing, finishedAt: answer.at }])
        setChanged(lambing.id)
      }),
    )
  }

  // Every clock has the same limit, so the first to start is the first to reach it.
  const rows: (Lambing | Finished)[] = [...lambings, ...finished].sort((a, b) => a.startedAt - b.startedAt || a.id - b.id)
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
              <li key={row.id} id={`lambing-${row.id}`} className={row.id === changed ? 'lv-lamb new' : 'lv-lamb'}>
                <div className="head">
                  <div>
                    <h2>{named(row)}</h2> <span className="lv-small lv-muted">startet {startTime(row.startedAt, now)}</span>
                  </div>
                  <button
                    className="lv-btn lv-bare" aria-label={`Ferdig, ${named(row)}`} aria-disabled={saving !== null} aria-busy={saving === row.id}
                    onClick={() => onFinish(row)}
                  >
                    <Icon d="M5 12.5l4.5 4.5L19 7.5" />Ferdig
                  </button>
                </div>
                <Clock startedAt={row.startedAt} now={now} />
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
          <button className="lv-btn lv-main" aria-disabled={saving !== null}>Fødsel i gang</button>
        </div>
      </form>
    </>
  )
}

function Clock({ startedAt, now }: { startedAt: number; now: number }) {
  const { gone, past, toLimit, toLimitShare, pastShare } = straining(startedAt, now)
  return (
    <>
      <p className={past ? 'lv-num lv-over' : 'lv-num'}>
        <span className="lv-big">
          {duration(toLimit).map(([n, unit], i) => (
            <Fragment key={unit}>{i > 0 && ' '}{n}<span className="lv-unit"> {unit}</span></Fragment>
          ))}
        </span>{' '}
        <span>{past ? 'over' : 'igjen til'} 2 timer</span>
      </p>
      <p className="lv-facts"><span>Pressveer i {words(gone)}</span> <span className="lv-muted">Grense 2–3 timer</span></p>
      <div className="lv-limit" aria-hidden="true">
        <span className="lv-la"><span className="lv-fr" style={{ width: `${toLimitShare * 100}%` }} /></span>
        <span className="lv-lb"><span className="lv-fp" style={{ width: `${pastShare * 100}%` }} /></span>
      </div>
    </>
  )
}
