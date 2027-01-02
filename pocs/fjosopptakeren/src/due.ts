import { long } from './clock'
import { earliest, FORGOTTEN, inOrder, isOnBarn, isOpen, lastOf, minuteOf, nameOf, stepName, type Alert, type Lambing, type Reached, type State, type Step, type Write } from './lambing'
import { HOUR, inNorway, MINUTE, timeOf } from './times'

// What is to be alerted about, when, and in which words (#13). Like `lambing.ts` it knows no server: the lambings and the alerts as they are and the
// time in; what is due now, and when something is due next, out. The receiver calls at that time (ADR 0013).

/** Minutes from a step: ten before its Nortura limit, at the limit, and for straining at the upper one too. */
const MOMENTS: Record<Step['kind'], number[]> = { started: [110, 120, 180], water_bag: [20, 30], lamb: [50, 60], finished: [] }
/** Nobody has answered for this long, and the next person gets it. */
export const PATIENCE = 5 * MINUTE
/** A phone that was not reached when others were is tried again for this long. */
const TRIED_FOR = 10 * MINUTE
/** An emergency alert rings for this long at the most, and how it goes is asked this often meanwhile. */
export const RINGS_FOR = 50 * MINUTE
const ASKED_EVERY = 15_000

const plus = (at: number, minutes: number) => (minuteOf(at) + minutes) * MINUTE
/** It came between two pictures that are not of the same minute. */
const isUncertain = (step: Step) => minuteOf(earliest(step)) !== minuteOf(step.at)
/** The step whose clock runs, when one does. */
function running(lambing: Lambing, now: number) {
  const last = isOnBarn(lambing, now) ? lastOf(lambing) : undefined
  return last && !last.late && last.key !== undefined ? last : undefined
}

/** The moments of the clock that runs, in order. By the earliest time it can have come, unless that had passed already when the clock began: then by the latest. None that had passed by both. */
function momentsOf(lambing: Lambing, now: number) {
  const step = running(lambing, now)
  if (!step) return []
  const began = lambing.clockAt ?? step.madeAt
  return MOMENTS[step.kind].flatMap((minutes) => {
    const at = [plus(earliest(step), minutes), plus(step.at, minutes)].find((due) => due > began)
    return at === undefined ? [] : [{ step, minutes, at, moment: `${step.kind} ${minutes}` }]
  }).sort((a, b) => a.at - b.at)
}

const LIMITS = { started: [120, '2 timer'], water_bag: [30, '30 min'], lamb: [60, '1 time'] } as const

/** At most 12 characters of a name a person gave. A number at the end is kept, so that two ear tags can be told apart. */
function short(name: string) {
  if (name.length <= 12) return name
  const tag = /(?<!\d)\d{1,8}$/.exec(name)?.[0] ?? ''
  return `${name.slice(0, 11 - tag.length)}…${tag}`
}

/** What an alert about a limit says, by the minute it is sent in: «10 min igjen til 2 timer». `name` comes first on the phone. `isSure` is false when it goes by the earliest time. */
export function limitWords(lambing: Lambing, step: Step, isSure: boolean, now: number): { title: string; body: string } {
  const kind = step.kind as keyof typeof LIMITS, [limit, called] = LIMITS[kind]
  const from = isSure ? step.at : earliest(step), gone = minuteOf(now) - minuteOf(from), left = `${limit - gone} min igjen til ${called}`
  const title = !isSure ? (gone < limit ? `kan ha ${left}` : `kan ha gått ${gone === limit ? called : long(gone)}`)
    : gone < limit ? left
    : kind === 'started' && gone >= 180 ? `pressveer i ${gone === 180 ? '3 timer' : long(gone)}`
    : `over ${called}`
  const until = timeOf(plus(from, limit)), steps = inOrder(lambing.steps)
  const body = !isSure ? `${stepName(steps, steps.indexOf(step))} kom ${timeOf(from)}–${timeOf(step.at)}. Grense ${called} mellom lam.`
    : kind === 'started' ? `Pressveer i ${long(gone)}. Grense 2–3 timer: ${until}–${timeOf(plus(from, 180))}.`
    : `${long(gone)} siden ${kind === 'lamb' ? 'siste lam' : 'vannblære'}. Grense ${called}: ${until}.`
  return { title, body: lambing.name && lambing.name.length > 12 ? `${lambing.name}. ${body}` : body }
}
/** The first line on the phone: who, and the number. */
export const titleFor = ({ lambings }: State, { lambing: id, moment, title }: Pick<Alert, 'lambing' | 'moment' | 'title'>) => {
  const lambing = lambings.find((one) => one.id === id)
  return moment === 'born' || !lambing ? title : `${lambing.name ? short(lambing.name) : nameOf(lambing)}: ${title}`
}

/** The alerts that have come due and are not written. Only the newest moment of a lambing is alerted about: one before it was missed, and the page says so. */
export function comeDue(state: State, now: number): Extract<Write, { do: 'due' }>[] {
  return state.lambings.flatMap((lambing) => {
    const passed = momentsOf(lambing, now).filter(({ at }) => at <= now)
    return passed.flatMap(({ step, at, moment }, i) =>
      state.alerts.some((alert) => alert.lambing === lambing.id && alert.key === step.key && alert.moment === moment && alert.due === at) ? []
        : [{ do: 'due' as const, lambing: lambing.id, key: step.key!, moment, at, ...limitWords(lambing, step, at !== plus(earliest(step), +moment.split(' ')[1]) || !isUncertain(step), i < passed.length - 1 ? at : now), missed: i < passed.length - 1 }])
  })
}
/** The words of an alert as it is sent now, when it is about a limit. */
export function wordsNow({ lambings }: State, alert: Alert, now: number) {
  const lambing = lambings.find(({ id }) => id === alert.lambing), step = lambing?.steps.find(({ key }) => key === alert.key)
  if (alert.moment === 'born' || !lambing || !step) return { title: alert.title, body: alert.body }
  return limitWords(lambing, step, alert.due !== plus(earliest(step), +alert.moment.split(' ')[1]) || !isUncertain(step), now)
}

export const isAboutLambs = ({ moment }: Pick<Alert, 'moment'>) => moment === 'born'
const wanted = (people: Reached[], alert: Pick<Alert, 'moment'>) => people.filter(({ lambs, limits }) => (isAboutLambs(alert) ? lambs : limits))
/** Who gets it next when nobody has answered: the one after the first on «Hvem er med», and so on down the list, the first one last. Once each. */
export function nextPerson({ people }: Pick<State, 'people'>, alert: Pick<Alert, 'moment' | 'again'>) {
  const [first, ...rest] = wanted(people, alert)
  return [...rest, ...(first ? [first] : [])].find(({ id }) => !alert.again.includes(id))
}
/** What the next person reads of why it comes again. With two it is the other one who has not answered. */
export function unansweredWords({ people }: Pick<State, 'people'>, alert: Alert, to: Reached) {
  const others = wanted(people, alert).filter(({ id }) => id !== to.id)
  return `${others.length === 1 ? `${others[0].name} har ikke` : 'Ingen har'} svart på ${5 * (alert.again.length + 1)} min.`
}

/** How the farm has it. `again`: an alert nobody answers goes to the next person. `emergency`: the owner has turned the emergency alert on. */
export type Rules = { again: boolean; emergency: boolean }

/** When an open alert goes to the next person, or nothing. */
export const againAt = (state: State, alert: Alert, rules: Rules) =>
  rules.again && isOpen(alert) && alert.sent !== undefined && nextPerson(state, alert) ? alert.sent + PATIENCE * (alert.again.length + 1) : undefined

/** What is to be done with an alert now: sent to those who lack it, sent to the next person, made to ring, or called off. */
export function tasksOf(state: State, alert: Alert, rules: Rules, now: number) {
  const again = againAt(state, alert, rules)
  return {
    send: isOpen(alert) && (alert.sent === undefined || (alert.missing.length > 0 && now < alert.due + TRIED_FOR)),
    again: again !== undefined && again <= now,
    ring: rules.emergency && isOpen(alert) && !alert.receipt && now < alert.due + RINGS_FOR,
    ask: isOpen(alert) && !!alert.rings,
    callOff: !isOpen(alert) && !!alert.rings,
  }
}
/** Whether anything is to be done now that is not only to ask how the ringing goes. */
export const hasWork = (state: State, rules: Rules, now: number) =>
  comeDue(state, now).length > 0 || state.alerts.some((alert) => { const { send, again, ring, callOff } = tasksOf(state, alert, rules, now); return send || again || ring || callOff })

/** When the app wants to be called next, or nothing: a moment, the next person, a ringing to ask about, or a lambing that leaves «Fjøset». */
export function nextCall(state: State, rules: Rules, now: number, more: (number | undefined)[] = []) {
  const all = [
    ...state.lambings.flatMap((lambing) => [...momentsOf(lambing, now).map(({ at }) => at), isOnBarn(lambing, now) ? lastOf(lambing)!.at + FORGOTTEN : undefined]),
    ...state.alerts.flatMap((alert) => [againAt(state, alert, rules), isOpen(alert) && alert.rings ? now + ASKED_EVERY : undefined]),
    ...more,
  ].filter((at): at is number => at !== undefined && at > now)
  return all.length ? Math.min(...all) : undefined
}

/** The next time it is noon in Norway, when the silent test may be told about. */
export function nextNoon(now: number) {
  let at = Math.floor(now / HOUR) * HOUR + HOUR
  while (inNorway(at).hour !== 12) at += HOUR
  return at
}
