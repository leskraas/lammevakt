import { useRouter } from '@tanstack/react-router'
import { Fragment, startTransition, useEffect, useOptimistic, useRef, useState } from 'react'
import { finish, inTime, list, start, wasRefused, waterBag } from './api'
import { clockTime, duration, reading, runningClock, startTime, type Step } from './clock'
import { Icon } from './Icon'
import { NAME_LENGTH } from './name'
import { drop, isMissing, keep, stepsOf, TAP_NAMES, type Tap, unsavedTaps, useUnsavedTaps } from './unsaved'

type List = NonNullable<Awaited<ReturnType<typeof list>>>
type Lambing = List['lambings'][number]
type Finished = Lambing & { finishedAt: number }
/** A start that is not saved. No clock runs. */
type Unstarted = { name: string; tap: Tap }

const QUIET = 600 // ms after a change where a tap may be meant for what was there before
const named = ({ name }: { name: string }) => name || 'Uten navn'
const rowOf = (id: number) => `lambing-${id}`
const rowOfTap = (tap: Tap) => (tap.kind === 'start' ? `start-${tap.key}` : rowOf(tap.id))
const focusHeading = () => document.querySelector('h1')?.focus({ preventScroll: true })
const CHECK = 'M5 12.5l4.5 4.5L19 7.5'
/** Where a row stands. A start that is not saved stands where its clock would have put it. */
const limitOf = (row: Lambing | Unstarted) => runningClock('tap' in row ? [{ kind: 'started', at: row.tap.at }] : row.steps).limitAt

/** The ongoing lambings and their clocks. Holds its own list, so losing contact never takes the clocks away. */
export function Lambings({ first }: { first: List & { arrivedAt?: number } }) {
  const router = useRouter()
  const [lambings, setLambings] = useState(first.lambings)
  const [finished, setFinished] = useState<Finished[]>([]) // here, since the last start
  const [changed, setChanged] = useState<{ row: string; by: 'start' | 'step' | 'finish' | 'unsaved' }>() // the last change made here
  const unsaved = useUnsavedTaps()
  const [noContactSince, setNoContactSince] = useState<number>()
  const [now, setNow] = useState(first.now)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useOptimistic<string | null>(null) // shows at once and ends with the action
  const isSaving = useRef(false)
  const listed = useRef(first.lambings) // the newest list, also for what began before it came
  const newest = useRef(first.now)
  const phoneIsBehind = useRef(0) // ms between the phone's clock and the server's
  const quietUntil = useRef(0) // for taps on the list
  const nextStartFrom = useRef(0)
  const answeredAt = useRef(0) // by the phone's clock

  const serverTime = () => Date.now() + phoneIsBehind.current
  const tick = () => setNow(serverTime())

  /** Every request goes through here, so we know since when nobody has answered. */
  async function ask<T>(request: () => Promise<T>) {
    const askedAt = Date.now()
    const answered = () => {
      answeredAt.current = Date.now()
      setNoContactSince(undefined)
    }
    try {
      const answer = await request()
      answered()
      return answer
    } catch (error) {
      if (wasRefused(error)) answered()
      else if (askedAt >= answeredAt.current) setNoContactSince(answeredAt.current + phoneIsBehind.current)
      throw error
    }
  }

  const dropSaved = (saved: Lambing[]) => drop(unsavedTaps().filter((tap) => !isMissing(tap, saved)))

  function show(next: List | null, askedAt: number) {
    if (!next) return void router.invalidate() // the farm's code is new: back to the code screen
    if (next.now < newest.current) return // a slow, older answer never wins
    newest.current = next.now
    // The server read its clock somewhere between the question and the answer. What we know changes only
    // when that rules it out, so a slow answer never makes the clocks late.
    phoneIsBehind.current = Math.min(next.now - askedAt, Math.max(next.now - Date.now(), phoneIsBehind.current))
    quietUntil.current = Date.now() + QUIET
    tick()
    listed.current = next.lambings
    setLambings(next.lambings)
    dropSaved(next.lambings)
  }

  async function refresh() {
    const askedAt = Date.now()
    const next = await ask(() => list(inTime())).catch(() => undefined)
    if (next === undefined) return
    show(next, askedAt)
    // What has the focus may go with this list: the focus moves before it does.
    const focused = document.activeElement
    const row = focused?.closest<HTMLElement>('.lv-lamb')
    const isUnsaved = unsavedTaps().some((tap) => rowOfTap(tap) === row?.id)
    const started = next?.lambings.find(({ key }) => row?.id === `start-${key}`)
    if (started) setChanged({ row: rowOf(started.id), by: 'start' })
    else if (row && !isUnsaved && !next?.lambings.some(({ id }) => row.id === rowOf(id))) focusHeading()
    else if (row && !isUnsaved && focused?.closest('.lv-unsaved')) row.focus({ preventScroll: true })
    return next
  }

  useEffect(() => {
    // A list that came with the page arrived when the page did, before the scripts that run this.
    const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    phoneIsBehind.current = first.now - (first.arrivedAt ?? (page ? performance.timeOrigin + page.responseStart : Date.now()))
    answeredAt.current = first.now - phoneIsBehind.current
    quietUntil.current = Date.now() + QUIET
    dropSaved(first.lambings) // the taps outlive a visit to the code screen
    tick()
    const onShown = async () => {
      if (document.visibilityState === 'hidden') return
      tick()
      const waiting = unsavedTaps()
      const before = listed.current
      await refresh()
      for (const tap of waiting) {
        const ended = tap.kind === 'finish' && !listed.current.some(({ id }) => id === tap.id) && before.find(({ id }) => id === tap.id)
        const finishedAt = ended && (await whenFinished(tap))
        if (!finishedAt) continue
        addLine(ended, finishedAt)
        if (document.activeElement?.matches('body, h1')) setChanged({ row: rowOf(ended.id), by: 'finish' })
      }
    }
    const timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', onShown)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShown)
    }
  }, [])

  useEffect(() => {
    const row = changed && document.getElementById(changed.row)
    if (!row) return
    // «Ferdig» or «Prøv igjen» is gone, and Safari never focuses a tapped button. The start field keeps the focus, for the next one.
    const focused = document.activeElement
    if (focused === document.body || (!row.contains(focused) && (changed.by === 'step' || changed.by === 'finish'))) row.focus({ preventScroll: true })
    if (changed.by === 'finish') return
    // Only a step's message comes into view, not its whole lambing: the button under the thumb stays there.
    const shown = (changed.by === 'unsaved' && row.querySelector('.lv-steps + .lv-unsaved')) || row
    shown.scrollIntoView({ block: changed.by === 'start' ? 'center' : 'nearest' })
    if (changed.by === 'unsaved') return
    // By hand, so the tone starts over on a second change, and is gone before a later one moves the row.
    const settle = () => row.classList.remove('new')
    row.classList.add('new')
    row.addEventListener('animationend', settle)
    return () => {
      row.removeEventListener('animationend', settle)
      settle()
    }
  }, [changed])

  /** Asks for one change. */
  const change = (tap: Tap): Promise<{ list: List; finishedAt?: number }> =>
    ask(async () => {
      if (tap.kind === 'start') return { list: await start({ data: { key: tap.key, name: tap.name, at: tap.at }, ...inTime() }) }
      if (tap.kind === 'water_bag') return { list: await waterBag({ data: { id: tap.id, key: tap.key, at: tap.at }, ...inTime() }) }
      const answer = await finish({ data: { id: tap.id, at: tap.at }, ...inTime() })
      return { list: answer.list, finishedAt: answer.at }
    })

  /** For a «Ferdig» the list shows is saved, when its answer was lost. Asking again changes nothing, and gives the stored time. */
  const whenFinished = (tap: Tap) => change(tap).then(({ finishedAt }) => finishedAt, () => undefined)

  const addLine = (lambing: Lambing, finishedAt: number) => setFinished((all) => [...all.filter(({ id }) => id !== lambing.id), { ...lambing, finishedAt }])

  /** Sends the taps in order. From the first one that is not saved, they are kept and shown as unsaved. */
  async function send(taps: Tap[]) {
    let before: Lambing | undefined // the lambing as it was last listed
    for (const [i, tap] of taps.entries()) {
      const askedAt = Date.now()
      if (tap.kind !== 'start') before = listed.current.find(({ id }) => id === tap.id) ?? before
      let isShown = false
      const showUnsaved = () => {
        if (isShown) return
        isShown = true
        keep(taps.slice(i))
        setChanged({ row: rowOfTap(tap), by: 'unsaved' })
      }
      // Once more when no answer comes, since the answer may be all that was lost. A server that hangs takes its
      // time over it, so the farmer is told first.
      const answer = await change(tap)
        .catch((error) => {
          if (wasRefused(error)) throw error
          showUnsaved()
          return change(tap)
        })
        .catch(() => undefined)
      if (answer) show(answer.list, askedAt)
      // Refused or unanswered, it may be saved all the same: by another phone, or by this tap.
      const next = answer ? answer.list : await refresh()
      if (!answer && (!next || isMissing(tap, next.lambings))) {
        showUnsaved()
        quietUntil.current = Date.now() + QUIET
        return
      }
      drop([tap])
      const saved = next?.lambings.find((lambing) => (tap.kind === 'start' ? lambing.key === tap.key : lambing.id === tap.id))
      const finishedAt = tap.kind === 'finish' && (answer ? answer.finishedAt : await whenFinished(tap))
      if (before && finishedAt) {
        addLine(before, finishedAt)
        setChanged({ row: rowOf(before.id), by: 'finish' })
      } else if (saved) {
        if (tap.kind === 'start') setFinished([])
        setChanged({ row: rowOf(saved.id), by: tap.kind === 'start' ? 'start' : 'step' })
      } else focusHeading() // ended, by now
    }
  }

  /** One save at a time. */
  async function save(what: string, taps: Tap[]) {
    if (isSaving.current) return
    isSaving.current = true
    setSaving(what)
    try {
      await send(taps)
    } finally {
      isSaving.current = false
    }
  }

  async function onStart(form: FormData) {
    const name = String(form.get('name'))
    setTyped(name) // React empties the form after an action: this is what it goes back to
    if (isSaving.current || Date.now() < nextStartFrom.current) return
    await save('start', [{ kind: 'start', key: crypto.randomUUID(), name, at: serverTime() }])
    nextStartFrom.current = Date.now() + QUIET
    setTyped('')
  }

  /** The steps not saved before go first, so a step tapped again keeps its first time. */
  function onStep(kind: 'water_bag' | 'finish', id: number) {
    if (Date.now() < quietUntil.current) return
    const waiting = stepsOf(id, unsavedTaps())
    const taps = waiting.some((tap) => tap.kind === kind) ? waiting : stepsOf(id, [...waiting, { kind, id, key: crypto.randomUUID(), at: serverTime() }])
    startTransition(() => save(`${kind}-${id}`, taps))
  }

  function onRetry(row: string, taps: Tap[]) {
    if (Date.now() < quietUntil.current) return
    startTransition(() => save(row, taps))
  }

  function onDiscard(row: string, taps: Tap[]) {
    if (isSaving.current || Date.now() < quietUntil.current) return
    if (taps[0].kind === 'start') focusHeading()
    else document.getElementById(row)?.focus({ preventScroll: true })
    quietUntil.current = Date.now() + QUIET
    drop(taps)
  }

  const frame = (taps: Tap[], row: Lambing | Unstarted, clock: string) => {
    const at = rowOfTap(taps[0])
    return <Unsaved taps={taps} name={named(row)} now={now} clock={clock} waits={saving !== null} busy={saving === at} onRetry={() => onRetry(at, taps)} onDiscard={() => onDiscard(at, taps)} />
  }

  const unstarted = unsaved.flatMap((tap): Unstarted[] => (tap.kind === 'start' ? [{ name: tap.name, tap }] : []))
  const byId = [...lambings, ...finished].sort((a, b) => a.id - b.id)
  const rows: (Lambing | Finished | Unstarted)[] = [...byId, ...unstarted].sort((a, b) => limitOf(a) - limitOf(b))
  return (
    <>
      <main>
        <h1 className="lv-top" tabIndex={-1} aria-live="polite">{`${lambings.length || 'Ingen'} ${lambings.length === 1 ? 'fødsel' : 'fødsler'} i gang`}</h1>
        {rows.length === 0 && <p className="lv-muted">Skriv søye eller binge nederst, og trykk «Fødsel i gang».</p>}
        <ul>
          {rows.map((row) => {
            if ('tap' in row)
              return (
                <li key={row.tap.key} id={rowOfTap(row.tap)} className="lv-lamb not-started" tabIndex={-1}>
                  <h2>{named(row)}</h2>
                  {frame([row.tap], row, 'Ingen klokke går.')}
                </li>
              )
            const steps = stepsOf(row.id, unsaved)
            return 'finishedAt' in row ? (
              <li key={row.id} id={rowOf(row.id)} className="finished" tabIndex={-1}>
                <span>{named(row)} ferdig {clockTime(row.finishedAt)}</span>
              </li>
            ) : (
              <li key={row.id} id={rowOf(row.id)} className="lv-lamb" tabIndex={-1}>
                <div className="head">
                  <div>
                    <h2>{named(row)}</h2> <span className="lv-small lv-muted">startet {startTime(row.steps[0].at, now)}</span>
                  </div>
                  <button
                    className="lv-btn lv-bare" aria-label={`Ferdig, ${named(row)}`} aria-disabled={saving !== null} aria-busy={saving === `finish-${row.id}`}
                    onClick={() => onStep('finish', row.id)}
                  >
                    <Icon d={CHECK} />{TAP_NAMES.finish}
                  </button>
                </div>
                <Clock steps={row.steps} now={now} />
                <div className="lv-steps">
                  <WaterBag lambing={row} waits={saving !== null} busy={saving === `water_bag-${row.id}`} onTap={() => onStep('water_bag', row.id)} />
                </div>
                {steps.length > 0 && frame(steps, row, `Klokka går fortsatt fra ${startTime(runningClock(row.steps).since, now)}.`)}
              </li>
            )
          })}
        </ul>
      </main>
      <form className="dock" action={onStart}>
        <div role="status">
          {noContactSince !== undefined && <p className="contact"><Icon d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17" dash="3.4 3.3" />Ingen kontakt siden {startTime(noContactSince, now)}</p>}
        </div>
        <div className="lv-dock">
          <input
            name="name" className="lv-field" aria-label="Søye eller binge" placeholder="Søye eller binge" maxLength={NAME_LENGTH}
            defaultValue={typed} readOnly={saving === 'start'} autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint="go"
          />
          <button className="lv-btn lv-main" aria-disabled={saving !== null} aria-busy={saving === 'start'}>{TAP_NAMES.start}</button>
        </div>
      </form>
    </>
  )
}

type UnsavedProps = { taps: Tap[]; name: string; now: number; clock: string; waits: boolean; busy: boolean; onRetry: () => void; onDiscard: () => void }

/** What was tapped and when, that it is not saved, and which clock runs all the same. */
function Unsaved({ taps, name, now, clock, waits, busy, onRetry, onDiscard }: UnsavedProps) {
  return (
    <div className="lv-unsaved">
      <p role="alert">{taps.map(({ kind, at }) => `«${TAP_NAMES[kind]}» ${startTime(at, now)}`).join(' og ')} er ikke lagret. {clock}</p>
      <div>
        <button type="button" className="lv-btn again" aria-label={`Prøv igjen, ${name}`} aria-disabled={waits} aria-busy={busy} onClick={onRetry}>Prøv igjen</button>
        <button type="button" className="lv-btn lv-bare" aria-label={`Forkast, ${name}`} aria-disabled={waits} onClick={onDiscard}>Forkast</button>
      </div>
    </div>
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
      {TAP_NAMES.water_bag}{time && <span className="lv-sub"><Icon d={CHECK} size={16} />{time}</span>}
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
