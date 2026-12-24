import { Link, useMatches, useParams, useRouter } from '@tanstack/react-router'
import { Fragment, type ReactNode, startTransition, useEffect, useId, useLayoutEffect, useOptimistic, useRef, useState } from 'react'
import type { Reason } from './actions.server'
import { finish, inTime, lamb, list, setTime, start, undo, waterBag } from './api'
import { allowedTimes, clockTime, duration, rangeText, reading, runningClock, startTime, type Step } from './clock'
import { EndedPage, Summary } from './Ended'
import { CHECK, FORWARD, Icon } from './Icon'
import { LambingPage, toggleOf } from './LambingPage'
import { NAME_LENGTH } from './name'
import { type Place, QUIET, useLeave } from './Page'
import { Big, named, rowOf } from './shared'
import { allUndos, clearBar, discardUndo, isRefused, offerLateUndo, offerUndo, openUndo, placeUndos, settleUndo, type Undo, UndoBar, undoOf, useUndos } from './Undo'
import { allIn, allSteps, canRetry, drop, keep, logsStep, nameOf, refusalNow, savedStep, seen, sending, STEP_NAMES, stepName, type StepTap, stepsOf, TAP_NAMES, type Tap, type TimeTap, unsavedTaps, useUnsavedTaps } from './unsaved'

type List = NonNullable<Awaited<ReturnType<typeof list>>>
type Lambing = List['lambings'][number]
/** `finishedAt` is undefined when no list has it as finished: then its start is undone, or the answer came before the list. */
type Finished = Lambing & { finishedAt: number | undefined }
/** A start that is not saved. No clock runs. */
type Unstarted = { name: string; tap: Tap }
type Answer = Awaited<ReturnType<typeof start>>

const rowOfTap = (tap: Tap) => (tap.kind === 'start' ? `start-${tap.key}` : rowOf(tap.id))
const focusHeading = () => document.querySelector('h1')?.focus({ preventScroll: true })
const focusLambing = (id: number) => (document.getElementById(rowOf(id)) ?? document.querySelector('h1'))?.focus({ preventScroll: true })
const messageOf = (tap: string) => `unsaved-${tap}`
const timeKey = (step: number) => `time-${step}`
/** What logs each step. */
const LOGS = { water_bag: waterBag, lamb }
/** Where a row stands. A start that is not saved stands where its clock would have put it. */
const limitOf = (row: Lambing | Unstarted) => runningClock('tap' in row ? [{ kind: 'started', at: row.tap.at }] : row.steps).limitAt

/** The ongoing lambings and their clocks, «Ferdige», or the page of the one in the address. Holds its own list, so losing contact never takes the clocks away. */
export function Lambings({ first }: { first: List & { arrivedAt?: number } }) {
  const router = useRouter()
  const leave = useLeave()
  const { id: address } = useParams({ strict: false })
  // Where a link to a lambing's page is. From the matched route, as the address above: `useLocation` changes before it.
  const place: Place = useMatches({ select: (all) => all.at(-1)?.routeId === '/_farm/ferdige' }) ? '/ferdige' : '/'
  const [lambings, setLambings] = useState(first.lambings)
  const [ended, setEnded] = useState(first.ended) // every finished one
  const [lines, setLines] = useState<Finished[]>([]) // the finished ones that stand in the list: here, since the last start, or with an unsaved step
  const [changed, setChanged] = useState<{ row: string; by: 'start' | 'step' | 'finish' | 'unsaved'; tap?: string }>() // the last change made here
  const unsaved = useUnsavedTaps()
  const bars = useUndos()
  const barsBox = useRef<HTMLDivElement>(null)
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
  const isOpened = ({ id }: Lambing) => String(id) === address
  const openedEnd = ended.find(isOpened)
  const opened = openedEnd ?? lambings.find(isOpened)
  const view = opened?.id ?? place
  const lastView = useRef(view)
  const leftAt = useRef<{ id: number; place: Place; top: number }>(undefined) // where on the screen a lambing was when its page was opened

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

  const isListed = (id: number) => listed.current.some((lambing) => lambing.id === id)
  /** Whether its lambing is finished, or its start undone, by the newest list. */
  const isGone = (tap: Tap) => tap.kind !== 'start' && !isListed(tap.id)

  /** Shows a finished lambing as its line, at its time when that is known. */
  function addLine(id: number, finishedAt = seen.get(id)?.finishedAt) {
    const lambing = seen.get(id)
    if (!lambing) return
    const line = { ...lambing, finishedAt }
    seen.set(id, line)
    quietUntil.current = Date.now() + QUIET // the line may push the others down
    setLines((all) => [...all.filter((one) => one.id !== id), line])
  }

  const removeLine = (gone: number) => setLines((all) => all.filter(({ id }) => id !== gone))

  /**
   * Takes in a list. What it has saved is no longer unsaved, but a refused step stays until the farmer discards it.
   * A lambing never takes an unsaved step with it, nor one on its way: its line comes at once, and `showEnded` or `send` finds the rest.
   */
  function takeIn(all: List) {
    const { lambings: next, ended } = all
    const known = allIn(all)
    listed.current = next
    for (const lambing of next) seen.set(lambing.id, lambing)
    for (const lambing of ended) seen.set(lambing.id, { ...lambing, finishedAt: lambing.end.at })
    setLambings(next)
    setEnded(ended)
    // A «Ferdig» that was undone, here or on the other phone: the lambing goes on, and so may its refused steps.
    setLines((all) => all.filter(({ id }) => !next.some((lambing) => lambing.id === id)).map((line) => ({ ...line, ...seen.get(line.id) })))
    // The same when the step they were refused for is undone, or has a time that leaves room for them.
    for (const { id, steps } of next)
      for (const tap of stepsOf(id, unsavedTaps())) {
        const refused = refusalNow(tap, steps)
        if (refused !== tap.refused) keep([{ ...tap, refused }])
      }
    placeUndos(known)
    for (const tap of unsavedTaps()) {
      const step = tap.refused ? undefined : savedStep(tap, known)
      if (!step) continue
      drop([tap])
      const end = ended.find(({ steps }) => steps.some(({ id }) => id === step.id))
      if (end) addLine(end.id) // saved, and the lambing ended after it
      const lambing = next.find(({ steps }) => steps.at(-1) === step)
      if (lambing && logsStep(tap)) offerLateUndo(lambing, step)
    }
    for (const tap of sending) if (tap.kind !== 'start' && isGone(tap) && savedStep(tap, known)) addLine(tap.id)
    keep([...sending].filter((tap) => isGone(tap) && !savedStep(tap, known) && !unsavedTaps().includes(tap)))
    for (const tap of unsavedTaps()) if (tap.kind !== 'start' && isGone(tap)) addLine(tap.id)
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
    takeIn(next)
  }

  async function refresh() {
    const askedAt = Date.now()
    const next = await ask(() => list(inTime())).catch(() => undefined)
    if (next === undefined) return
    const undosBefore = allUndos()
    show(next, askedAt)
    // What has the focus may go with this list: the focus moves before it does.
    const focused = document.activeElement
    const bar = focused?.closest<HTMLElement>('.lv-undo')
    if (bar && allUndos() !== undosBefore) focusLambing(Number(bar.dataset.lambing))
    const row = focused?.closest<HTMLElement>('.lv-lamb')
    const tap = unsavedTaps().find((tap) => rowOfTap(tap) === row?.id)
    const noneToRetry = !unsavedTaps().some((tap) => rowOfTap(tap) === row?.id && !tap.refused) // «Prøv igjen» goes, but not a refused step's frame
    const line = focused?.closest<HTMLElement>('.finished')
    if (next?.lambings.some(({ id }) => line?.id === rowOf(id))) line!.focus({ preventScroll: true }) // it becomes its lambing again
    const started = next?.lambings.find(({ key }) => row?.id === `start-${key}`)
    if (started) setChanged({ row: rowOf(started.id), by: 'start' })
    else if (row && ((tap && isGone(tap)) || next?.ended.some(({ id }) => row.id === rowOf(id)))) row.focus({ preventScroll: true }) // it becomes its line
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
    takeIn(first) // the taps outlive a visit to the code screen
    void showEnded()
    tick()
    const onShown = async () => {
      if (document.visibilityState === 'hidden') return
      tick()
      await refresh()
      await showEnded()
    }
    const timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', onShown)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onShown)
    }
  }, [])

  // Before anything is scrolled into view: the list ends above the bars, however tall they are.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--bars', `${barsBox.current?.offsetHeight ?? 0}px`)
  })

  // An address that is no lambing, also when its start was just undone, leads to the list.
  const isAstray = address !== undefined && !opened
  useEffect(() => {
    if (isAstray) leave('/')
  }, [isAstray])

  // To another page, and from a lambing's page back to the same place in the list or in «Ferdige».
  useLayoutEffect(() => {
    const id = lastView.current
    if (id === view) return
    lastView.current = view
    quietUntil.current = Date.now() + QUIET // a second tap may land on something new
    if (opened) return void scrollTo(0, 0) // newer browsers give a promise, which is no cleanup
    const row = typeof id === 'number' ? document.getElementById(rowOf(id)) : null
    if (!row) scrollTo(0, 0)
    else if (leftAt.current?.id === id && leftAt.current.place === place) scrollBy(0, row.getBoundingClientRect().top - leftAt.current!.top)
    else row.scrollIntoView({ block: 'center' })
    const target = row ?? document.querySelector('h1')
    target?.focus({ preventScroll: true })
  }, [view])

  useEffect(() => {
    const row = changed && document.getElementById(changed.row)
    // On a lambing's page a refused time is told at the top, and the farmer may be far down in the list of steps.
    if (!row) return void (changed?.tap && document.getElementById(messageOf(changed.tap))?.closest('.lv-unsaved')?.scrollIntoView({ block: 'nearest' }))
    // «Ferdig» or «Prøv igjen» is gone, and Safari never focuses a tapped button. The start field keeps the focus, for the next one.
    const focused = document.activeElement
    if (focused?.matches('body, h1') || (!row.contains(focused) && (changed.by === 'step' || changed.by === 'finish'))) row.focus({ preventScroll: true })
    // Only a step's message comes into view, not its whole lambing: the button under the thumb stays there.
    const shown = (changed.by === 'unsaved' && row.querySelector('.lv-steps ~ .lv-unsaved:last-child')) || row
    shown.scrollIntoView({ block: changed.by === 'start' ? 'center' : 'nearest' })
    if (changed.by === 'unsaved' || changed.by === 'finish') return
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
      if (tap.kind === 'time') return setTime({ data: { id: tap.id, step: tap.step, at: tap.at }, ...inTime() })
      if (tap.kind !== 'finish') return LOGS[tap.kind]({ data: { id: tap.id, key: tap.key, at: tap.at }, ...inTime() })
      return finish({ data: { id: tap.id, key: tap.key, at: tap.at }, ...inTime() })
    })

  const askUndo = (undone: Undo) => ask(() => undo({ data: { id: undone.id, step: undone.steps.at(-1)!.id }, ...inTime() }))

  /**
   * Asks about each unsaved step whose lambing is gone from the list: when it ended, or that its start is undone, and whether
   * the step was saved first. Sending it again changes nothing, unless a «Ferdig» is undone just then: then it saves the step.
   * Without an answer the next list asks again.
   */
  async function showEnded() {
    const bar = openUndo()
    // The same for an undo without an answer. Not of a «Ferdig»: gone from the list, that one stands.
    if (bar?.failed && bar.steps.at(-1)!.kind !== 'finished' && !isListed(bar.id)) {
      const answer = await askUndo(bar).catch(() => undefined)
      if (!answer) return
      if (openUndo() === bar) {
        if (document.activeElement?.closest('.lv-undo')) focusLambing(bar.id)
        settleUndo(bar, answer.refused ? (answer.refused.last ?? 'unanswered') : 'undone')
      }
    }
    for (const tap of unsavedTaps()) {
      if (tap.kind === 'start' || !isGone(tap) || sending.has(tap) || (tap.refused && (tap.refused.kind === 'undone' || seen.get(tap.id)?.finishedAt))) continue
      const answer = await change(tap).catch(() => undefined)
      if (!answer) return
      const isDiscarded = !unsavedTaps().some(({ key }) => key === tap.key)
      const refused = answer.refused?.last
      if (isDiscarded && refused?.kind === 'undone') {
        removeLine(tap.id)
        continue
      }
      if (!isDiscarded && (!tap.refused || refused?.kind === 'undone')) answer.refused ? keep([{ ...tap, refused }]) : drop([tap])
      if (tap.kind === 'finish' && !tap.refused && !isDiscarded && answer.last?.kind === 'finished') offerLateUndo(seen.get(tap.id)!, answer.last)
      addLine(tap.id, answer.finishedAt)
      const focused = document.activeElement
      if (focused?.matches('body, h1') || focused?.closest('li')?.id === rowOfTap(tap)) setChanged({ row: rowOfTap(tap), by: 'finish' })
    }
  }

  /** Sends the taps in order. A refused one is kept with its reason. From the first one that may be saved later, they are kept and shown as unsaved. */
  async function send(taps: Tap[]) {
    for (const tap of taps) sending.add(tap)
    for (const [i, tap] of taps.entries()) {
      const askedAt = Date.now()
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
        .catch(() => {
          showUnsaved()
          return change(tap)
        })
        .catch(() => undefined)
      if (answer) show(answer.list, askedAt)
      // Refused or unanswered, it may be saved all the same: by another phone, or by this tap.
      const next = answer ? answer.list : await refresh()
      sending.delete(tap)
      const isUnsaved = (!answer || !!answer.refused) && (!next || !savedStep(tap, allIn(next)))
      const refused = answer?.refused?.last
      const isEnded = !!next && isGone(tap)
      if (isUnsaved && tap.kind !== 'start' && (refused || isEnded)) {
        keep([{ ...tap, refused }]) // without a reason yet, `showEnded` asks for it
        if (isEnded) addLine(tap.id, answer?.finishedAt)
        setChanged({ row: rowOfTap(tap), by: tap.kind === 'finish' && !refused ? 'finish' : 'unsaved', tap: tap.key })
        continue
      }
      if (isUnsaved) {
        showUnsaved()
        quietUntil.current = Date.now() + QUIET
        break
      }
      drop([tap])
      if (tap.kind !== 'start' && isEnded && !answer?.finishedAt) {
        // Saved, and the lambing ended after it.
        addLine(tap.id)
        setChanged({ row: rowOf(tap.id), by: 'finish' })
        continue
      }
      const saved = next?.lambings.find((lambing) => (tap.kind === 'start' ? lambing.key === tap.key : lambing.id === tap.id))
      if (tap.kind !== 'start' && answer?.finishedAt) {
        if (tap.kind === 'finish') offerUndo(seen.get(tap.id)!, answer.last!)
        addLine(tap.id, answer.finishedAt)
        setChanged({ row: rowOf(tap.id), by: 'finish' })
      } else if (saved) {
        if (tap.kind === 'start') setLines((all) => all.filter(({ id }) => unsavedTaps().some((one) => rowOfTap(one) === rowOf(id))))
        const step = savedStep(tap, next!.lambings)
        if (step && logsStep(tap)) offerUndo(saved, step)
        setChanged({ row: rowOf(saved.id), by: tap.kind === 'start' ? 'start' : 'step' })
      } else focusHeading() // ended, by now
    }
    for (const tap of taps) sending.delete(tap) // also those after one that failed
    void showEnded()
  }

  /** Takes back the last step in the bar. It can be sent again, since it names the step. */
  async function takeBack(bar: Undo) {
    const step = bar.steps.at(-1)!
    const askedAt = Date.now()
    const answer = await askUndo(bar)
      .catch(() => {
        settleUndo(bar, 'unanswered')
        return askUndo(bar)
      })
      .catch(() => undefined)
    if (answer) show(answer.list, askedAt)
    const next = answer ? answer.list : await refresh()
    const lambing = next?.lambings.find(({ id }) => id === bar.id)
    // Without an answer the list may tell, but not when the start is undone: that lambing is in no list.
    const known = next && allIn(next).find(({ id }) => id === bar.id)
    const isUndone = answer ? !answer.refused : !!known && !known.steps.some(({ id }) => id === step.id)
    const refused = answer?.refused?.last
    settleUndo(bar, isUndone ? 'undone' : (refused ?? 'unanswered'))
    if (lambing || (!isUndone && !refused)) setChanged({ row: rowOf(bar.id), by: isUndone ? 'step' : 'unsaved' })
    else focusHeading()
    void showEnded()
  }

  /** One change at a time. */
  async function alone(what: string, work: () => Promise<void>) {
    if (isSaving.current) return
    isSaving.current = true
    setSaving(what)
    try {
      await work()
    } finally {
      isSaving.current = false
    }
  }

  const save = (what: string, taps: Tap[]) =>
    alone(what, () => {
      clearBar() // it is about the step before
      return send(taps)
    })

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
    const waiting = stepsOf(id, unsavedTaps()).filter((tap) => !tap.refused && logsStep(tap)) // only its own «Prøv igjen» sends a new time
    const taps = kind !== 'lamb' && waiting.some((tap) => tap.kind === kind) ? waiting : stepsOf(id, [...waiting, { kind, id, key: crypto.randomUUID(), at: serverTime() }])
    startTransition(() => save(`${kind}-${id}`, taps))
  }

  function onRetry(row: string, taps: Tap[]) {
    if (Date.now() < quietUntil.current) return
    startTransition(() => save(row, taps))
  }

  /** The page's form for a step's time. It stays open for as long as the new time can be tried again. */
  const onSaveTime = ({ id, steps }: Lambing, step: Lambing['steps'][number], at: number, onSettled: () => void) =>
    sendTime({ kind: 'time', key: timeKey(step.id), id, step: step.id, stepName: stepName(steps, step), at }, onSettled)

  /** «Prøv igjen» in a new time's own message. On the page «Endre tid» then has the focus, unless the farmer has moved on. */
  const onRetryTime = (tap: TimeTap) =>
    sendTime(tap, () => {
      if (document.activeElement?.matches('body, h1, .again')) document.getElementById(toggleOf(tap.step))?.focus({ preventScroll: true })
    })

  /** `onSettled` runs once the time is saved, or never can be. */
  function sendTime(tap: TimeTap, onSettled: () => void) {
    if (Date.now() < quietUntil.current) return
    startTransition(() =>
      alone(tap.key, async () => {
        await send([tap])
        const steps = listed.current.find(({ id }) => id === tap.id)?.steps
        if (!steps || !unsavedTaps().includes(tap) || !canRetry(tap, steps, serverTime())) onSettled()
      }),
    )
  }

  function onDiscard(row: string, taps: Tap[]) {
    if (isSaving.current || Date.now() < quietUntil.current) return
    const isUndone = taps[0].refused?.kind === 'undone' // then there is no «ferdig» line to leave
    if (isUndone) for (const tap of taps) if (tap.kind !== 'start') removeLine(tap.id)
    if (isUndone || taps[0].kind === 'start') focusHeading()
    else document.getElementById(row)?.focus({ preventScroll: true })
    quietUntil.current = Date.now() + QUIET
    drop(taps)
  }

  function onBar(bar: Undo) {
    if (isSaving.current || Date.now() < quietUntil.current) return
    if (!isRefused(bar)) return startTransition(() => alone(`undo-${bar.id}`, () => takeBack(bar)))
    focusLambing(bar.id)
    quietUntil.current = Date.now() + QUIET
    discardUndo(bar)
  }

  /** One frame for what can be tried again, one for each reason it can't, and one for each new time. A finished lambing has only the one. */
  const frames = (taps: Tap[], row: Lambing | Finished | Unstarted, clock: string) => {
    const ended = 'finishedAt' in row ? (undoneStart(taps) ?? { kind: 'finished' as const, at: row.finishedAt }) : undefined
    const lastOf = ({ refused }: Tap) => ended ?? refused
    const same = (tap: Tap) => lastOf(tap) && `${lastOf(tap)!.kind} ${lastOf(tap)!.at}`
    const isTime = (tap: Tap): tap is TimeTap => tap.kind === 'time' && !ended
    const steps = 'tap' in row ? [] : row.steps
    const times = taps.filter(isTime).map((tap) => {
      const step = steps.find(({ id }) => id === tap.step)
      const retry = canRetry(tap, steps, now) ? () => onRetryTime(tap) : undefined
      const why = !step ? <Why last={steps.at(-1)!} now={now} /> : retry ? `Tiden er fortsatt ${startTime(step.at, now)}.` : `Må være ${rangeText(allowedTimes(steps, step, now), now)}.`
      return <Unsaved key={tap.key} taps={[tap]} name={named(row)} now={now} why={why} waits={saving !== null} busy={saving === tap.key} onRetry={retry} onDiscard={() => onDiscard(rowOfTap(tap), [tap])} />
    })
    const others = taps.filter((tap) => !isTime(tap))
    const logs = [...new Set(others.map(same))].map((reason) => {
      const some = others.filter((tap) => same(tap) === reason)
      const last = lastOf(some[0])
      const at = rowOfTap(some[0])
      const retry = last ? undefined : () => onRetry(at, some)
      return <Unsaved key={last ? some[0].key : 'again'} taps={some} name={named(row)} now={now} why={last ? <Why last={last} now={now} /> : clock} waits={saving !== null} busy={saving === at} onRetry={retry} onDiscard={() => onDiscard(at, some)} />
    })
    return [...logs, ...times]
  }

  const goesOn = ({ steps }: Lambing) => `Klokka går fortsatt fra ${startTime(runningClock(steps).since, now)}.`
  const isUndoing = (one: Undo) => !isRefused(one) && saving === `undo-${one.id}`
  const whyNot = ({ failed }: Undo) => failed && failed !== 'unanswered' && <Why last={failed} now={now} />

  /** To a lambing's page. A tap right after a change may be meant for what was there before. */
  const linkTo = (id: number, props: { className: string; 'aria-label'?: string }, children: ReactNode) => (
    <Link
      to="/fodsel/$id" params={{ id: String(id) }} state={{ from: place }} {...props}
      onClick={(event) => {
        if (Date.now() < quietUntil.current) return event.preventDefault()
        leftAt.current = { id, place, top: document.getElementById(rowOf(id))!.getBoundingClientRect().top }
      }}
    >
      {children}
    </Link>
  )
  const chevron = <Icon d={FORWARD} />

  if (opened) {
    const steps = openedEnd ? allSteps(openedEnd) : opened.steps
    const last = undoOf({ ...opened, steps }, bars)
    const taps = stepsOf(opened.id, unsaved)
    return (
      <LambingPage
        back={openedEnd ? '/ferdige' : '/'} name={named(opened)} steps={steps} now={openedEnd?.end.at ?? now} undo={last} reason={whyNot(last)}
        waits={saving !== null} busy={isUndoing(last)} onUndo={() => onBar(last)}
        unsaved={taps} frames={(some) => (openedEnd ? frames(underLine(some), { ...openedEnd, finishedAt: openedEnd.end.at }, '') : frames(some, opened, goesOn(opened)))}
        time={openedEnd ? undefined : {
          steps: opened.steps,
          saving: opened.steps.find(({ id }) => saving === timeKey(id))?.id,
          onSave: (step, at, onSettled) => onSaveTime(opened, step, at, onSettled),
          onMoved: () => (quietUntil.current = Date.now() + QUIET),
        }}
      >
        {openedEnd ? <Summary lambing={openedEnd} /> : <Clock steps={opened.steps} now={now} />}
      </LambingPage>
    )
  }
  if (place === '/ferdige')
    return <EndedPage ended={ended} linkTo={(id, children) => linkTo(id, { className: 'open' }, <>{children}{chevron}</>)} />

  const unstarted = unsaved.flatMap((tap): Unstarted[] => (tap.kind === 'start' ? [{ name: tap.name, tap }] : []))
  const byId = [...lambings, ...lines].sort((a, b) => a.id - b.id)
  const rows: (Lambing | Finished | Unstarted)[] = [...byId, ...unstarted].sort((a, b) => limitOf(a) - limitOf(b))
  return (
    <>
      <main>
        <header className="lv-top">
          <h1 tabIndex={-1} aria-live="polite">{`${lambings.length || 'Ingen'} ${lambings.length === 1 ? 'fødsel' : 'fødsler'} i gang`}</h1>
          <Link to="/ferdige" state={{ from: '/' }} className="lv-btn lv-bare">Ferdige</Link>
        </header>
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
            const line = 'finishedAt' in row && `${named(row)}${undoneStart(steps) ? '' : ` ferdig${timeIfKnown(row.finishedAt, now)}`}`
            return 'finishedAt' in row ? (
              <li key={row.id} id={rowOf(row.id)} className="finished" tabIndex={-1}>
                {ended.some(({ id }) => id === row.id) ? linkTo(row.id, { className: 'open' }, <><span>{line}</span>{chevron}</>) : <p>{line}</p>}
                {frames(underLine(steps), row, '')}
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
                  {linkTo(row.id, { className: 'lv-btn lv-bare lv-tall edit', 'aria-label': `Endre, ${named(row)}` }, 'Endre')}
                </div>
                {frames(steps, row, goesOn(row))}
              </li>
            )
          })}
        </ul>
      </main>
      <div className="bottom">
        <div className="bars" role="status" ref={barsBox}>
          {bars.map((bar) => (
            <UndoBar
              key={isRefused(bar) ? bar.steps[0].id : 'bar'} undo={bar} name={named(bar)} now={now} reason={whyNot(bar)}
              waits={saving !== null} busy={isUndoing(bar)} onTap={() => onBar(bar)}
            />
          ))}
        </div>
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
      </div>
    </>
  )
}

type UnsavedProps = { taps: Tap[]; name: string; now: number; why: ReactNode; waits: boolean; busy: boolean; onRetry?: () => void; onDiscard: () => void }

/** After the word it belongs to. */
const timeIfKnown = (time: number | undefined, now: number) => (time ? ` ${startTime(time, now)}` : '')
/** A finished lambing's steps that are not saved. A «Ferdig» on its way is no news: the lambing is finished. */
const underLine = (taps: Tap[]) => taps.filter((tap) => tap.refused || tap.kind !== 'finish')
/** Set on a tap when the other phone took back the start of its lambing: then the lambing is not finished. */
const undoneStart = (taps: Tap[]) => taps.find(({ refused }) => refused?.kind === 'undone')?.refused

/** Why a step or an undo was refused. A step and its time share a line. */
function Why({ last, now }: { last: Reason | { kind: 'finished'; at?: number }; now: number }) {
  const time = timeIfKnown(last.at, now)
  if (last.kind === 'finished') return <>Fødselen er <span className="whole">ferdig{time}.</span></>
  if (last.kind === 'undone') return <><span className="whole">«{STEP_NAMES.started}»{time}</span> er angret.</>
  return <>Siste steg er <span className="whole">«{STEP_NAMES[last.kind]}»{time}.</span></>
}

/** What was tapped and when, that it is not saved, and which clock runs all the same or why it was refused. */
function Unsaved({ taps, name, now, why, waits, busy, onRetry, onDiscard }: UnsavedProps) {
  const message = useId() // one lambing can have two frames, whose buttons have the same names
  return (
    <div className="lv-unsaved">
      <p id={message} role="alert">{taps.map((tap, i) => <Fragment key={tap.key}>{i > 0 && ' og '}<span id={messageOf(tap.key)} className="whole">«{nameOf(tap)}» {startTime(tap.at, now)}</span></Fragment>)} er ikke lagret. {why}</p>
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
        <Big parts={duration(toLimit)} />{' '}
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
