import { useRouter } from '@tanstack/react-router'
import { Fragment, startTransition, useEffect, useId, useOptimistic, useRef, useState } from 'react'
import { finish, inTime, lamb, list, start, waterBag } from './api'
import { clockTime, duration, reading, runningClock, startTime, type Step } from './clock'
import { Icon } from './Icon'
import { NAME_LENGTH } from './name'
import { drop, isMissing, keep, type Refusal, STEP_NAMES, type StepTap, stepsOf, TAP_NAMES, type Tap, unsavedTaps, useUnsavedTaps } from './unsaved'

type List = NonNullable<Awaited<ReturnType<typeof list>>>
type Lambing = List['lambings'][number]
/** `finishedAt` is missing until an answer says when. */
type Finished = Lambing & { finishedAt?: number }
/** A start that is not saved. No clock runs. */
type Unstarted = { name: string; tap: Tap }
type Answer = Awaited<ReturnType<typeof start>>

const QUIET = 600 // ms after a change where a tap may be meant for what was there before
const named = ({ name }: { name: string }) => name || 'Uten navn'
const rowOf = (id: number) => `lambing-${id}`
const rowOfTap = (tap: Tap) => (tap.kind === 'start' ? `start-${tap.key}` : rowOf(tap.id))
const focusHeading = () => document.querySelector('h1')?.focus({ preventScroll: true })
const CHECK = 'M5 12.5l4.5 4.5L19 7.5'
/** What logs each step. */
const LOGS = { water_bag: waterBag, lamb }
/** Where a row stands. A start that is not saved stands where its clock would have put it. */
const limitOf = (row: Lambing | Unstarted) => runningClock('tap' in row ? [{ kind: 'started', at: row.tap.at }] : row.steps).limitAt

/** The ongoing lambings and their clocks. Holds its own list, so losing contact never takes the clocks away. */
export function Lambings({ first }: { first: List & { arrivedAt?: number } }) {
  const router = useRouter()
  const [lambings, setLambings] = useState(first.lambings)
  const [finished, setFinished] = useState<Finished[]>([]) // here, since the last start, or with a refused step
  const [changed, setChanged] = useState<{ row: string; by: 'start' | 'step' | 'finish' | 'unsaved' }>() // the last change made here
  const unsaved = useUnsavedTaps()
  const [noContactSince, setNoContactSince] = useState<number>()
  const [now, setNow] = useState(first.now)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useOptimistic<string | null>(null) // shows at once and ends with the action
  const isSaving = useRef(false)
  const listed = useRef(first.lambings) // the newest list, also for what began before it came
  const onItsWay = useRef<Lambing>(undefined) // the lambing whose step is being sent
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
      if (askedAt >= answeredAt.current) setNoContactSince(answeredAt.current + phoneIsBehind.current)
      throw error
    }
  }

  /** Whether its lambing is finished, by the newest list. */
  const isGone = (tap: Tap) => tap.kind !== 'start' && !listed.current.some(({ id }) => id === tap.id)
  /** The lambing whose step is being sent, when the newest list lacks it. It stays on the screen until we know how the step went. */
  const held = () => (listed.current.some(({ id }) => id === onItsWay.current?.id) ? undefined : onItsWay.current)
  /** The screen is the newest list, and the lambing held beside it. */
  function showListed() {
    const heldLambing = held()
    setLambings(heldLambing ? [...listed.current, heldLambing] : listed.current)
  }
  /** From here on the screen follows the newest list again. */
  function letGo() {
    if (held()) quietUntil.current = Date.now() + QUIET // it leaves, and the others move up
    onItsWay.current = undefined
    showListed()
  }
  /** A refused step stays until the farmer discards it, and one on its way until we know how it went. */
  const dropSaved = (saved: Lambing[]) => {
    const heldLambing = held()
    drop(unsavedTaps().filter((tap) => !tap.refused && !isMissing(tap, saved) && !(heldLambing && rowOfTap(tap) === rowOf(heldLambing.id))))
  }

  /** Shows a finished lambing as its line, at its time when that is known. That is now also why its refused steps can't be saved. */
  function addLine(lambing: Lambing, finishedAt?: number) {
    const refused = unsavedTaps().filter((tap) => tap.refused?.lambing.id === lambing.id)
    const at = finishedAt ?? refused.find((tap) => tap.refused?.last.kind === 'finished')?.refused?.last.at
    quietUntil.current = Date.now() + QUIET // the line may push the others down
    if (held()?.id === lambing.id) letGo() // the line takes its place
    setFinished((all) => [...all.filter(({ id }) => id !== lambing.id), { ...lambing, finishedAt: at }])
    keep(refused.map((tap) => ({ ...tap, refused: { lambing, last: { kind: 'finished', at } } })))
  }

  /** A refused step never leaves the screen with its lambing: the line comes at once, and `showEnded` finds its time. */
  function keepRefused() {
    for (const tap of unsavedTaps()) if (tap.refused && isGone(tap)) addLine(tap.refused.lambing)
  }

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
    onItsWay.current = next.lambings.find(({ id }) => id === onItsWay.current?.id) ?? onItsWay.current // with what the other phone logged
    showListed()
    dropSaved(next.lambings)
    keepRefused()
  }

  async function refresh() {
    const askedAt = Date.now()
    const next = await ask(() => list(inTime())).catch(() => undefined)
    if (next === undefined) return
    show(next, askedAt)
    // What has the focus may go with this list: the focus moves before it does.
    const focused = document.activeElement
    const row = focused?.closest<HTMLElement>('.lv-lamb')
    const heldLambing = held()
    if (heldLambing && row?.id === rowOf(heldLambing.id)) return next // it stays as it is
    const tap = unsavedTaps().find((tap) => rowOfTap(tap) === row?.id)
    const noneToRetry = !unsavedTaps().some((tap) => rowOfTap(tap) === row?.id && !tap.refused) // «Prøv igjen» goes, but not a refused step's frame
    const started = next?.lambings.find(({ key }) => row?.id === `start-${key}`)
    if (started) setChanged({ row: rowOf(started.id), by: 'start' })
    else if (row && tap && isGone(tap)) row.focus({ preventScroll: true }) // it becomes its line
    else if (row && !tap && !next?.lambings.some(({ id }) => row.id === rowOf(id))) focusHeading()
    else if (row && noneToRetry && focused?.closest('.lv-unsaved')?.querySelector('.again')) row.focus({ preventScroll: true })
    return next
  }

  useEffect(() => {
    // A list that came with the page arrived when the page did, before the scripts that run this.
    const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    phoneIsBehind.current = first.now - (first.arrivedAt ?? (page ? performance.timeOrigin + page.responseStart : Date.now()))
    answeredAt.current = first.now - phoneIsBehind.current
    quietUntil.current = Date.now() + QUIET
    dropSaved(first.lambings) // the taps outlive a visit to the code screen
    keepRefused()
    void showEnded(unsavedTaps())
    tick()
    const onShown = async () => {
      if (document.visibilityState === 'hidden') return
      tick()
      const waiting = unsavedTaps()
      const before = listed.current
      await refresh()
      await showEnded(waiting, before)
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
    if (focused?.matches('body, h1') || (!row.contains(focused) && (changed.by === 'step' || changed.by === 'finish'))) row.focus({ preventScroll: true })
    if (changed.by === 'finish') return
    // Only a step's message comes into view, not its whole lambing: the button under the thumb stays there.
    const shown = (changed.by === 'unsaved' && row.querySelector('.lv-steps ~ .lv-unsaved:last-child')) || row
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
  const change = (tap: Tap): Promise<Answer> =>
    ask(() => {
      if (tap.kind === 'start') return start({ data: { key: tap.key, name: tap.name, at: tap.at }, ...inTime() })
      if (tap.kind !== 'finish') return LOGS[tap.kind]({ data: { id: tap.id, key: tap.key, at: tap.at }, ...inTime() })
      return finish({ data: { id: tap.id, at: tap.at }, ...inTime() })
    })

  /**
   * The line and its time for each «Ferdig» and each refused step whose lambing is gone from the list. Asking again
   * changes nothing on a finished lambing, and gives the stored time.
   */
  async function showEnded(taps: Tap[], before: Lambing[] = []) {
    for (const tap of taps) {
      if (!isGone(tap) || (tap.kind !== 'finish' && !tap.refused) || (tap.refused?.last.kind === 'finished' && tap.refused.last.at)) continue
      const lambing = tap.refused?.lambing ?? before.find(({ id }) => rowOf(id) === rowOfTap(tap))
      const answer = lambing && (await change(tap).catch(() => undefined))
      if (!lambing || !answer) continue
      addLine(lambing, answer.finishedAt)
      if (tap.kind !== 'finish' && !answer.refused) drop([tap]) // it was saved: only the answer was lost
      if (document.activeElement?.matches(`body, h1, #${rowOf(lambing.id)} *`)) setChanged({ row: rowOf(lambing.id), by: 'finish' })
    }
  }

  /** Sends the taps in order. A refused one is kept with its reason. From the first one that may be saved later, they are kept and shown as unsaved. */
  async function send(taps: Tap[]) {
    let before: Lambing | undefined // the lambing as it was last listed
    for (const [i, tap] of taps.entries()) {
      const askedAt = Date.now()
      onItsWay.current = tap.kind === 'start' ? undefined : listed.current.find(({ id }) => id === tap.id)
      before = onItsWay.current ?? before
      let isShown = false
      const showUnsaved = () => {
        if (isShown) return
        isShown = true
        keep(taps.slice(i))
        setChanged({ row: rowOfTap(tap), by: 'unsaved' })
      }
      // Once more when no answer comes, since the answer may be all that was lost. A server that hangs takes its
      // time over it, so the farmer is told first.
      let answer = await change(tap)
        .catch(() => {
          showUnsaved()
          return change(tap)
        })
        .catch(() => undefined)
      if (answer) show(answer.list, askedAt)
      // Refused or unanswered, it may be saved all the same: by another phone, or by this tap.
      const newList = answer ? answer.list : await refresh()
      // Without an answer, a list that came while the step was on its way may have told that the lambing is finished.
      const next = newList?.lambings ?? (newList === undefined && isGone(tap) ? listed.current : undefined)
      const isEnded = !!next && isGone(tap)
      // The list says that it is finished, but only the answer says when. A «Ferdig» has then got what it asked for.
      // Not when the list was lost too: nobody answers, and the other buttons wait.
      if (!answer && newList && isEnded && tap.kind === 'finish') answer = await change(tap).catch(() => undefined)
      letGo()
      const last: Refusal['last'] | undefined = answer?.refused?.last ?? (!answer && isEnded && tap.kind !== 'finish' ? { kind: 'finished' } : undefined)
      if (before && last && next && (last.kind === 'finished' || isEnded || isMissing(tap, next))) {
        keep([{ ...tap, refused: { last, lambing: before } }])
        if (last.kind === 'finished' || isEnded) addLine(before, answer?.finishedAt)
        setChanged({ row: rowOfTap(tap), by: 'unsaved' })
        continue
      }
      if ((!answer || answer.refused) && (!next || isMissing(tap, next))) {
        showUnsaved()
        quietUntil.current = Date.now() + QUIET
        return
      }
      drop([tap])
      const saved = next?.find((lambing) => (tap.kind === 'start' ? lambing.key === tap.key : lambing.id === tap.id))
      if (before && answer && (answer.finishedAt || isEnded)) {
        addLine(before, answer.finishedAt)
        setChanged({ row: rowOf(before.id), by: 'finish' })
      } else if (saved) {
        if (tap.kind === 'start') setFinished((all) => all.filter(({ id }) => unsavedTaps().some((one) => rowOfTap(one) === rowOf(id))))
        setChanged({ row: rowOf(saved.id), by: tap.kind === 'start' ? 'start' : 'step' })
      } else focusHeading() // ended, by now
    }
    void showEnded(unsavedTaps())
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

  /** The steps not saved before go first, so a step tapped again keeps its first time. «Lam født» again is one more lamb. */
  function onStep(kind: StepTap, id: number) {
    if (Date.now() < quietUntil.current) return
    const waiting = stepsOf(id, unsavedTaps()).filter((tap) => !tap.refused)
    const taps = kind !== 'lamb' && waiting.some((tap) => tap.kind === kind) ? waiting : stepsOf(id, [...waiting, { kind, id, key: crypto.randomUUID(), at: serverTime() }])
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

  /** One frame for what can be tried again, and one for each reason the server gave. */
  const frames = (taps: Tap[], row: Lambing | Unstarted, clock: string) => {
    const reasonOf = ({ refused }: Tap) => refused && reasonFor(refused.last, now)
    return [...new Set(taps.map(reasonOf))].map((reason) => {
      const some = taps.filter((tap) => reasonOf(tap) === reason)
      const at = rowOfTap(some[0])
      const retry = reason ? undefined : () => onRetry(at, some)
      return <Unsaved key={reason ? some[0].key : 'again'} taps={some} name={named(row)} now={now} why={reason ?? clock} waits={saving !== null} busy={saving === at} onRetry={retry} onDiscard={() => onDiscard(at, some)} />
    })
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
                  {frames([row.tap], row, 'Ingen klokke går.')}
                </li>
              )
            const steps = stepsOf(row.id, unsaved)
            return 'finishedAt' in row ? (
              <li key={row.id} id={rowOf(row.id)} className="finished" tabIndex={-1}>
                <p>{named(row)} ferdig{timeIfKnown(row.finishedAt, now)}</p>
                {frames(steps.filter((tap) => tap.refused), row, '')}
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
                  <Lamb lambing={row} waits={saving !== null} busy={saving === `lamb-${row.id}`} onTap={() => onStep('lamb', row.id)} />
                </div>
                {frames(steps, row, `Klokka går fortsatt fra ${startTime(runningClock(row.steps).since, now)}.`)}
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

type UnsavedProps = { taps: Tap[]; name: string; now: number; why: string; waits: boolean; busy: boolean; onRetry?: () => void; onDiscard: () => void }

/** After the word it belongs to. */
const timeIfKnown = (time: number | undefined, now: number) => (time ? ` ${startTime(time, now)}` : '')
const reasonFor = (last: Refusal['last'], now: number) =>
  `${last.kind === 'finished' ? 'Fødselen er ferdig' : `Siste steg er «${STEP_NAMES[last.kind]}»`}${timeIfKnown(last.at, now)}.`

/** What was tapped and when, that it is not saved, and which clock runs all the same or why it was refused. */
function Unsaved({ taps, name, now, why, waits, busy, onRetry, onDiscard }: UnsavedProps) {
  const message = useId() // one lambing can have two frames, whose buttons have the same names
  return (
    <div className="lv-unsaved">
      <p id={message} role="alert">{taps.map(({ key, kind, at }, i) => <Fragment key={key}>{i > 0 && ' og '}<span className="whole">«{TAP_NAMES[kind]}» {startTime(at, now)}</span></Fragment>)} er ikke lagret. {why}</p>
      <div>
        {onRetry && <button type="button" className="lv-btn again" aria-label={`Prøv igjen, ${name}`} aria-describedby={message} aria-disabled={waits} aria-busy={busy} onClick={onRetry}>Prøv igjen</button>}
        <button type="button" className="lv-btn lv-bare" aria-label={`Forkast, ${name}`} aria-describedby={message} aria-disabled={waits} onClick={onDiscard}>Forkast</button>
      </div>
    </div>
  )
}

type StepProps = { lambing: Lambing; waits: boolean; busy: boolean; onTap: () => void }

/** Once, and never after a lamb. */
function WaterBag({ lambing, waits, busy, onTap }: StepProps) {
  const logged = lambing.steps.find((step) => step.kind === 'water_bag')
  const time = logged && clockTime(logged.at)
  const isOver = !!logged || lambing.steps.some((step) => step.kind === 'lamb')
  return (
    <button
      className={isOver ? 'lv-btn lv-tall lv-stack lv-logged' : 'lv-btn lv-tall lv-stack'} aria-label={`${TAP_NAMES.water_bag}${time ? ` ${time}` : ''}, ${named(lambing)}`}
      aria-disabled={waits || isOver} aria-busy={busy} onClick={isOver ? undefined : onTap}
    >
      {TAP_NAMES.water_bag} {time && <span className="lv-sub"><Icon d={CHECK} size={16} />{time}</span>}
    </button>
  )
}

/** Once for each lamb. */
function Lamb({ lambing, waits, busy, onTap }: StepProps) {
  const lambs = lambing.steps.filter((step) => step.kind === 'lamb')
  const last = lambs.at(-1)
  return (
    <button
      className="lv-btn lv-tall lv-stack" aria-label={`Lam født, ${last ? `${lambs.length} lam ${clockTime(last.at)}, ` : ''}${named(lambing)}`}
      aria-disabled={waits} aria-busy={busy} onClick={onTap}
    >
      {TAP_NAMES.lamb} {last && <span className="lv-sub">{lambs.length} lam, {clockTime(last.at)}</span>}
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
