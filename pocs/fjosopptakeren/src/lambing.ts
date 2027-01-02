import { clockTime, HOUR, inNorway, MINUTE, timeOf } from './times'

// Every rule about lambings (ADR 0005). It knows no server and no page: the lambings as they are, an action and the time in;
// what to write, or why not, out. `actions.server.ts` reads and writes, and the one-file journey plays it.

export type StepKind = 'started' | 'water_bag' | 'lamb' | 'finished'
/** One thing logged. `from`: it came between two pictures, and this is the first of them. `late`: a lamb logged more than an hour after it came, so no clock runs. `key`: the tap, the mark or the sighting it came with. `madeAt`: when it was logged. `corrected`: who gave it another time. */
export type Step = { id: number; lambing: number; kind: StepKind; at: number; madeAt: number; corrected?: string; from?: number; late?: boolean; key?: string; camera?: boolean; by?: string; sighting?: string; picture?: string }
/** `clockAt`: when the clock that runs now began to run, so that a moment from before it gives no alert. */
export type Lambing = { id: number; key: string; name?: string; steps: Step[]; clockAt?: number; taken?: { person: number; by: string; at: number; accesses: number[] } }
/**
 * An alert about a lambing, written before anything is sent (ADR 0013). `key`: of the step it is about. `moment`: «born», or which limit is near or passed.
 * `sent`: when the first phone had it. `missing`: the phones it did not reach. `again`: who has had it once more, since nobody answered. `stopped`: nobody is
 * to have it any more. `rings`: the emergency alert with this `receipt` may be ringing.
 */
export type Alert = {
  id: number; lambing: number; key: string; moment: string; due: number; title: string; body: string; picture?: string
  sent?: number; got: number[]; missing: number[]; again: number[]; answered?: number; stopped?: number; notSent?: 'failed' | 'missed' | 'nobody'; receipt?: string; rings?: boolean
}
/** Somebody who is in with alerts on, and about what. */
export type Reached = { id: number; name: string; lambs: boolean; limits: boolean }
/** The lambings as they are. `number` rises with every change. `undone`: the steps taken back. `alerts`: those that are not over, and the last days'. `people`: in the order of «Hvem er med». */
export type State = { number: number; lambings: Lambing[]; undone: { key: string; lambing: number; step: number }[]; alerts: Alert[]; people: Reached[] }

export type Actor = { person: number } | 'camera'

/** What each action takes. `at` is the moment it is about. */
export type Inputs = {
  start: { key: string; at: number; name?: string }
  /** Without `lambing` it goes to the one called `name`, or to the last one logged on that has no more than straining, or opens one. */
  water_bag: { key: string; at: number; lambing?: number; name?: string }
  /** `lambing`: the one whose page it was logged on. `lambs`: how many came at once. `name`: what a person called the lambing. `from`, the picture before it, counts only from the camera. */
  lamb: { key: string; at: number; lambing?: number; from?: number; lambs?: number; name?: string }
  /** «Stemmer» on a silent note: what the camera saw, and a person says is right. */
  confirm: { key: string; at: number; from?: number; lambs?: number }
  /** Only a person ends a lambing. */
  finish: { key: string; at: number; lambing: number }
  /** `isBack`: «Angre» gives the step the time it had, with the `from` it had. */
  set_time: { step: number; at: number; from?: number; isBack?: boolean }
  /** Without a name it is called by when it began. */
  name: { lambing: number; name?: string }
  take: { lambing: number }
  give_back: { lambing: number }
  /** The key names a tap, a mark or a sighting, and all that came with it goes. `step`: only this one of several lambs seen at once. */
  take_back: { key: string; step?: number }
  put_back: { key: string; step?: number }
}
export type ActionName = keyof Inputs

/** A change to store. `lambing` is the id of one that is there, or the key of the one opened in the same go. */
export type Write =
  /** `isNameOfStep`: the name came with what was logged, and goes with it. */
  | { do: 'open'; key: string; name?: string; takenBy?: number; isNameOfStep?: boolean }
  | { do: 'step'; lambing: number | string; kind: StepKind; at: number; from?: number; late?: boolean; key: string }
  /** A lamb the camera found is one a person has logged already. */
  | { do: 'match'; step: number; key: string }
  /** A lamb a person logs is a mark too, with the same key (ADR 0005). */
  | { do: 'mark'; key: string; at: number }
  | { do: 'undo' | 'redo'; lambing: number; key: string; step?: number }
  | { do: 'time'; lambing: number; step: number; at: number; from?: number; late: boolean; by: number | null }
  /** `key`: of the step it came with, which it goes back with. */
  | { do: 'name'; lambing: number; name: string | null; key?: string }
  | { do: 'take'; lambing: number; person: number }
  /** `reopen`: the alerts that were answered with it, and are about the clock that still runs. */
  | { do: 'give_back'; lambing: number; reopen: number[] }
  | { do: 'alert'; lambing: number | string; key: string; title: string; body: string }
  /** A limit is near or passed. `missed`: it is too late to say so, as another has come since. */
  | { do: 'due'; lambing: number; key: string; moment: string; at: number; title: string; body: string; missed: boolean }

/** A rule said no, so the same again changes nothing. */
export type Refused = { refused: 'finished' | 'taken' | 'unknown' | 'future' | 'out of order' | 'not the camera’s' }

/** A lamb belongs to the lambing where something was logged last, when that is no further from it than this. */
const TOGETHER = 3 * HOUR
/** From this long after a lamb came no clock starts, and a find this soon after a person's own is the same lamb. */
const LATE = HOUR
/** Clocks differ a little between machines. */
const AHEAD = MINUTE

/** By the minute they are about, then as they were logged. The last one decides the clock. */
export const inOrder = <One extends Pick<Step, 'id' | 'at'>>(steps: One[]) => [...steps].sort((a, b) => minuteOf(a.at) - minuteOf(b.at) || a.id - b.id)
export const lastOf = ({ steps }: Lambing) => inOrder(steps).at(-1)
const isUnderWay = (lambing: Lambing) => lambing.steps.length > 0 && !lambing.steps.some(({ kind }) => kind === 'finished')
/** When something was last logged on a lambing, whenever it was about. */
const loggedLast = ({ steps }: Lambing) => Math.max(...steps.map(({ madeAt }) => madeAt))
/** A lambing with no step left but «Ferdig» is taken back. */
const isThere = ({ steps }: Lambing) => steps.some(({ kind }) => kind !== 'finished')
/** The first moment it can have been. */
export const earliest = ({ at, from = at }: Pick<Step, 'at' | 'from'>) => from
export const minuteOf = (at: number) => Math.floor(at / MINUTE)

/** Where a lamb goes when nobody has said: the lambing where something was logged last, or none. */
function belongsTo(lambings: Lambing[], at: number, late: boolean) {
  const mine = lambings.filter(isUnderWay).sort((a, b) => loggedLast(b) - loggedLast(a))
    .find((lambing) => !late || lastOf(lambing)!.late) // never a lamb from the night on the ewe that is lambing in the morning
  return mine && Math.abs(at - lastOf(mine)!.at) <= TOGETHER ? mine : undefined
}

const NUMBERS: Record<string, string> = { en: '1', én: '1', ett: '1', to: '2', tre: '3', fire: '4', fem: '5', seks: '6', sju: '7', syv: '7', åtte: '8', ni: '9', ti: '10', elleve: '11', tolv: '12' }
/** Words as they can be compared: «Binge 3» and «binge tre» are the same. */
export const plain = (text: string) => text.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => NUMBERS[word] ?? word).join(' ')
/** Whether two names are of the same ewe or pen. The number is enough: «2417» is «Søye 2417». */
export function isCalled(one: string | undefined, other: string) {
  const [short, long] = [plain(one ?? ''), plain(other)].sort((a, b) => a.length - b.length)
  return !!short && (short === long || (/\d/.test(short) && long.endsWith(` ${short}`)))
}
/** Where something goes that a person has said the name of, or not: to the lambing called that, or to one without a name, which then gets it. */
function placeFor(lambings: Lambing[], at: number, late: boolean, name?: string) {
  if (name === undefined) return belongsTo(lambings, at, late)
  const named = lambings.filter((lambing) => isUnderWay(lambing) && isCalled(lambing.name, name) && Math.abs(at - lastOf(lambing)!.at) <= FORGOTTEN)
  return named.sort((a, b) => loggedLast(b) - loggedLast(a))[0] ?? belongsTo(lambings.filter((lambing) => lambing.name === undefined), at, late)
}
/** Opens a lambing for what has no place, or gives the one it goes to the name that was said. */
const placed = (there: Lambing | undefined, key: string, name: string | undefined, takenBy: number | undefined): Write[] =>
  !there ? [{ do: 'open', key, name, takenBy, isNameOfStep: true }] : name !== undefined && there.name === undefined ? [{ do: 'name', lambing: there.id, name, key }] : []

const spanOf = (from: number | undefined, at: number) => (from !== undefined && timeOf(from) !== timeOf(at) ? `mellom ${timeOf(from)} og ${timeOf(at)}` : timeOf(at))
/** The words of the alert for a new lamb. They are enough alone, and claim no more than was seen. */
export const lambAlert = (lambs: number, from: number | undefined, at: number) => ({
  title: lambs > 1 ? `${lambs} nye lam i fjøset` : 'Nytt lam i fjøset',
  body: `Kom ${spanOf(from, at)}.`,
})

/** Where a step's time can be set: from the step before it to the one after it, or to now. The first has no `from`. */
export function allowedTimes(steps: Pick<Step, 'id' | 'at' | 'from'>[], id: number, now: number): { from?: number; to: number } {
  const all = inOrder(steps), i = all.findIndex((step) => step.id === id), next = all[i + 1]
  return { from: all[i - 1]?.at, to: next ? Math.min(earliest(next), now) : now }
}
/** By the whole minute, as the page shows them. */
export const isAllowed = (at: number, { from = -Infinity, to }: { from?: number; to: number }) => minuteOf(from) <= minuteOf(at) && minuteOf(at) <= minuteOf(to)

/** At most 40 characters on one line, or nothing. */
const clean = (name = '') => name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, 40).trim() || undefined

/** An alert that somebody is still to answer. */
export const isOpen = ({ stopped }: Alert) => stopped === undefined
const openOf = ({ alerts }: State, lambing: number) => alerts.filter((alert) => alert.lambing === lambing && isOpen(alert))

/** The lambings whose steps a change touches: what was alerted about before it is over, and another clock may run. */
export const touchedBy = (writes: Write[]) => writes.flatMap((write) => (['step', 'undo', 'redo', 'time'].includes(write.do) && 'lambing' in write && typeof write.lambing === 'number' ? [write.lambing] : []))

/** `isSeen`: the camera saw it, also when it is a person who says so. */
function lamb({ lambings }: State, who: Actor, input: Inputs['lamb'], now: number, isSeen = who === 'camera'): Write[] | Refused {
  const { key, lambing: id } = input
  const at = Math.min(input.at, now) // a phone's clock can be ahead
  const from = isSeen ? input.from : undefined, called = isSeen ? undefined : clean(input.name), { lambs = 1 } = input
  const late = now - at > LATE
  const given = id === undefined ? undefined : lambings.find((one) => one.id === id)
  if (id !== undefined && !given) return { refused: 'unknown' }
  if (given && !isUnderWay(given)) return { refused: 'finished' }

  const writes: Write[] = isSeen ? [] : [{ do: 'mark', key, at: input.at }]
  // Two people marked the same picture: that is one lamb.
  if (!isSeen && id === undefined && called === undefined && lambings.some(({ steps }) => steps.some((step) => step.kind === 'lamb' && step.at === at))) return writes
  let left = lambs
  if (isSeen) {
    // The farmer often taps before two looks have seen it.
    const own = lambings.flatMap(({ steps }) => steps).filter((step) => step.kind === 'lamb' && !step.camera && !step.sighting && step.at >= at - LATE)
    for (const step of own.slice(0, left)) writes.push({ do: 'match', step: step.id, key })
    left -= writes.length
    if (!left) return writes
  }
  const there = given ?? placeFor(lambings, at, late, called)
  writes.push(...placed(there, key, called, who === 'camera' ? undefined : who.person))
  const lambing = there?.id ?? key
  for (let i = 0; i < left; i++) writes.push({ do: 'step', lambing, kind: 'lamb', at, from, late, key })
  if (who === 'camera') writes.push({ do: 'alert', lambing, key, ...lambAlert(left, from, at) })
  return writes
}

/** What an action changes: nothing when it is done already, so everything is safe to send twice. */
export function decide<Name extends ActionName>(state: State, name: Name, who: Actor, input: Inputs[Name], now: number): Write[] | Refused
export function decide(state: State, name: ActionName, who: Actor, input: any, now: number): Write[] | Refused {
  const { lambings, undone } = state
  if (who === 'camera' && name !== 'lamb') return { refused: 'not the camera’s' }
  const withKey = (key: string) => lambings.filter(({ steps }) => steps.some((step) => step.key === key))
  if ('at' in input) {
    if (input.at > now + AHEAD && !(name === 'lamb' && who !== 'camera')) return { refused: 'future' }
    if (name === 'confirm' && undone.some(({ key }) => key === input.key)) return [{ do: 'redo', lambing: undone.find(({ key }) => key === input.key)!.lambing, key: input.key }]
    if (input.key && (undone.some(({ key }) => key === input.key) || withKey(input.key).length)) return []
  }
  switch (name) {
    case 'lamb': return lamb(state, who, input, now)
    case 'confirm': return lamb(state, who, input, now, true)
    case 'start': {
      const { key, at, name: called } = input as Inputs['start']
      return [{ do: 'open', key, name: clean(called), takenBy: (who as { person: number }).person }, { do: 'step', lambing: key, kind: 'started', at, key }]
    }
    case 'water_bag': case 'finish': {
      const { key, at, name: said } = input as Inputs['water_bag'], called = clean(said)
      let { lambing } = input as Inputs['water_bag']
      if (name === 'water_bag' && lambing === undefined) {
        const there = placeFor(lambings.filter(({ name, steps }) => steps.every(({ kind }) => kind === 'started') || (called && isCalled(name, called))), at, false, called)
        const writes = placed(there, key, called, (who as { person: number }).person)
        if (!there) return [...writes, { do: 'step', lambing: key, kind: 'water_bag', at, key }]
        const rest = decide(state, name, who, { key, at, lambing: there.id }, now)
        return 'refused' in rest || !rest.length ? rest : [...writes, ...rest]
      }
      const mine = lambings.find(({ id }) => id === lambing)
      if (!mine || !isThere(mine)) return { refused: 'unknown' }
      const last = lastOf(mine)!, kind = name === 'finish' ? 'finished' : name
      if (mine.steps.some((step) => step.kind === kind)) return [] // the first one counts, when two phones log it
      if (!isUnderWay(mine)) return { refused: 'finished' }
      if (kind === 'water_bag' && mine.steps.some((step) => step.kind === 'lamb')) return { refused: 'out of order' }
      return [{ do: 'step', lambing: mine.id, kind, at: Math.max(at, last.at), key }]
    }
    case 'set_time': {
      const { step: id, at, from, isBack } = input as Inputs['set_time']
      const mine = lambings.find(({ steps }) => steps.some((step) => step.id === id))
      if (!mine) return { refused: 'unknown' }
      const step = mine.steps.find((one) => one.id === id)!
      if (!isAllowed(at, allowedTimes(mine.steps, id, now))) return { refused: 'out of order' }
      if (minuteOf(at) === minuteOf(step.at) && step.from === from) return []
      return [{ do: 'time', lambing: mine.id, step: id, at, from: isBack ? from : undefined, late: step.kind === 'lamb' && step.madeAt - at > LATE, by: isBack ? null : (who as { person: number }).person }]
    }
    case 'name': {
      const mine = lambings.find(({ id }) => id === input.lambing), called = clean(input.name)
      if (!mine || !isThere(mine)) return { refused: 'unknown' }
      return called === mine.name ? [] : [{ do: 'name', lambing: mine.id, name: called ?? null }]
    }
    case 'take': case 'give_back': {
      const mine = lambings.find(({ id }) => id === input.lambing)
      const { person } = who as { person: number }
      if (!mine || !mine.steps.length) return { refused: 'unknown' }
      if (name === 'give_back') {
        const { taken } = mine
        if (taken?.person !== person) return []
        return [{ do: 'give_back', lambing: mine.id, reopen: state.alerts.filter((alert) => alert.lambing === mine.id && alert.answered === taken.at && alert.key === lastOf(mine)!.key).map(({ id }) => id).slice(-1) }]
      }
      // A new alert asks anew, whoever took the one before.
      if (mine.taken && !openOf(state, mine.id).length) return mine.taken.person === person ? [] : { refused: 'taken' }
      return isUnderWay(mine) ? [{ do: 'take', lambing: mine.id, person }] : { refused: 'finished' }
    }
    case 'take_back': {
      const { key, step } = input as Inputs['take_back']
      const mine = withKey(key).find(({ steps }) => step === undefined || steps.some(({ id }) => id === step))
      // The mark goes with the last of them.
      return mine ? [{ do: 'undo', lambing: mine.id, key, step: mine.steps.filter((one) => one.key === key).length > 1 ? step : undefined }] : []
    }
    case 'put_back': {
      const { key, step } = input as Inputs['put_back']
      const gone = undone.find((one) => one.key === key && (step === undefined || one.step === step))
      return gone ? [{ do: 'redo', lambing: gone.lambing, key, step }] : []
    }
  }
}

type Timed = Pick<Step, 'kind' | 'at' | 'from' | 'late' | 'madeAt'>

/** What a page shows of a lambing. It is what the receiver keeps, so it holds no more than «Fjøset» and the lambing's own page need. */
export type Shown = {
  id: number
  name: string
  lambs: number
  steps: Timed[]
  /** Who logged the last lamb, or the last step before there is one. Null for the camera, and empty for what came from Fødselsuret. */
  by: string | null
  /** What «Stemmer ikke» takes back: the last lamb, when the camera saw it. */
  seen?: string
  /** The picture the last lamb was seen in. */
  picture?: string
  /** Who answered last. */
  taken?: { by: string; at: number; mine: boolean }
  /** An alert has come that nobody has answered. */
  asks?: boolean
  /** When an alert was due that is not sent yet. */
  unsent?: number
}
/** As the receiver has it. `accesses`: the phones of the one who has taken it, so that each phone can be told «Du» without asking the database. */
export type Copied = Omit<Shown, 'taken'> & { taken?: { by: string; at: number; accesses: number[] } }

/** A lambing without a name is called by when it began. */
export const nameOf = ({ name, steps }: Pick<Lambing, 'name' | 'steps'>) => name ?? `Lamming ${timeOf(inOrder(steps)[0].at)}`

/** How long after the last step a lambing is no longer shown as going on. */
export const FORGOTTEN = 24 * HOUR
/** «Fjøset» forgets one nobody has logged on for a day. It is under way on «Fødsler» until somebody ends it. */
export const isOnBarn = (lambing: Lambing, now: number) => isUnderWay(lambing) && lastOf(lambing)!.at > now - FORGOTTEN

/** The lambings under way, the one where something was logged last first. */
export function underWay(state: State, now: number): Copied[] {
  return state.lambings.filter((lambing) => isOnBarn(lambing, now)).sort((a, b) => loggedLast(b) - loggedLast(a)).map((lambing) => {
    const steps = inOrder(lambing.steps), lambs = steps.filter(({ kind }) => kind === 'lamb'), last = lambs.at(-1) ?? steps.at(-1)!
    const open = openOf(state, lambing.id), isLate = ({ sent, notSent, due }: Alert) => sent === undefined && (notSent === 'failed' || due < now - MINUTE)
    return {
      id: lambing.id, name: nameOf(lambing), lambs: lambs.length, steps: steps.map(({ kind, at, from, late, madeAt }) => ({ kind, at, from, late, madeAt })),
      by: last.camera ? null : last.by ?? '', seen: last.camera ? last.key : undefined, picture: last.picture,
      taken: lambing.taken && { by: lambing.taken.by, at: lambing.taken.at, accesses: lambing.taken.accesses },
      asks: open.some(({ sent }) => sent !== undefined) || undefined, unsent: open.find(isLate)?.due,
    }
  })
}

/** The lambings as one phone sees them. */
export const seenBy = (access: number | undefined, lambings: Copied[]): Shown[] =>
  lambings.map(({ taken, ...rest }) => ({ ...rest, taken: taken && { by: taken.by, at: taken.at, mine: access !== undefined && taken.accesses.includes(access) } }))

/** The alert the others get when somebody has answered. */
export const takenAlert = (by: string, lambing: string, at: number) => ({ title: `${by} tar den`, body: `${lambing}. Svarte ${clockTime(at, 0)}.` })

/** How many lambs there are in the lambing a lamb born now would join. `lambings`: the one logged on last first, as `underWay` gives them. */
export function lambsNow(lambings: Pick<Shown, 'lambs' | 'steps'>[], now: number) {
  const first = lambings[0]
  return first && Math.abs(now - first.steps.at(-1)!.at) <= TOGETHER ? first.lambs : 0
}

/** «Lam 2», «Pressveer» … `steps` are all of the lambing's, in order. */
export const stepName = (steps: Pick<Step, 'kind'>[], i: number) =>
  ({ started: 'Pressveer', water_bag: 'Vannblære', finished: 'Ferdig', lamb: `Lam ${steps.slice(0, i + 1).filter(({ kind }) => kind === 'lamb').length}` })[steps[i].kind]

/** What the lambing with this key's lamb says of it: «Lam 2 på Binge 3». Nothing when the lamb started it. */
export function joined({ lambings }: State, key: string) {
  const mine = lambings.find(({ steps }) => steps.some((step) => step.key === key))
  if (!mine || mine.steps.length < 2) return
  const steps = inOrder(mine.steps)
  return `${stepName(steps, steps.findIndex((step) => step.key === key))} på ${nameOf(mine)}`
}

/** What the strip says of what was logged with this key: «Lam født 21:58, Binge 3», and whether a clock runs. Nothing when it was logged from before. */
export function toldOf({ lambings }: State, key: string) {
  const mine = lambings.find(({ steps }) => steps.some((step) => step.key === key))
  if (!mine) return
  const steps = inOrder(mine.steps), own = steps.filter((step) => step.key === key), [{ kind, at }] = own
  const nth = steps.filter((step) => step.kind === 'lamb').indexOf(own[0]) + 1
  const what = kind !== 'lamb' ? stepName(own, 0) : `${own.length > 1 ? `${own.length} lam` : nth > 1 ? `Lam ${nth}` : 'Lam'} født`
  const where = mine.name ?? (steps.length > own.length ? nameOf(mine) : undefined)
  return { text: `${what} ${timeOf(at)}${where ? `, ${where}` : ''}`, fact: steps.at(-1)!.late ? 'Ingen klokke går' : 'Klokka går' }
}

/** A lambing as «Fødsler» and its own page show it, finished or not. */
export type Born = {
  id: number
  name: string
  isNamed: boolean
  state: 'on barn' | 'under way' | 'finished'
  lambs: number
  /** In order, without «Ferdig». */
  steps: (Timed & Pick<Step, 'id' | 'key' | 'by' | 'camera' | 'corrected'>)[]
  end?: { at: number; by?: string }
}

/** Every lambing that is not taken back, the last one to begin first. */
export const allBorn = ({ lambings }: State, now: number): Born[] =>
  lambings.filter(isThere).map((lambing): Born => {
    const steps = inOrder(lambing.steps), end = steps.find(({ kind }) => kind === 'finished')
    return {
      id: lambing.id, name: nameOf(lambing), isNamed: lambing.name !== undefined,
      state: end ? 'finished' : isOnBarn(lambing, now) ? 'on barn' : 'under way',
      lambs: steps.filter(({ kind }) => kind === 'lamb').length,
      steps: steps.filter((step) => step !== end).map(({ id, kind, at, from, late, madeAt, key, by, camera, corrected }) => ({ id, kind, at, from, late, madeAt, key, by, camera, corrected })),
      end: end && { at: end.at, by: end.by },
    }
  }).sort((a, b) => earliest(b.steps[0]) - earliest(a.steps[0]))

/** What a lambing whose last lamb was logged long after it came says of itself. */
export const lateWords = (madeAt: number) =>
  `${[5, 6, 7, 8, 9, 10].includes(inNorway(madeAt).hour) ? 'Logget om morgenen' : 'Logget i ettertid'}. Ingen klokke går, og ingen grense varsler.`
