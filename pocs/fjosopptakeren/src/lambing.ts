import { clockTime, HOUR, inNorway, MINUTE, timeOf } from './times'

// Every rule about lambings (ADR 0005). It knows no server and no page: the lambings as they are, an action and the time in;
// what to write, or why not, out. `actions.server.ts` reads and writes, and the one-file journey plays it.

export type StepKind = 'started' | 'water_bag' | 'lamb' | 'finished'
/** One thing logged. `from`: it came between two pictures, and this is the first of them. `late`: a lamb logged more than an hour after it came, so no clock runs. `key`: the tap, the mark or the sighting it came with. `madeAt`: when it was logged. `corrected`: who gave it another time. */
export type Step = { id: number; lambing: number; kind: StepKind; at: number; madeAt: number; corrected?: string; from?: number; late?: boolean; key?: string; camera?: boolean; by?: string; sighting?: string; picture?: string }
export type Lambing = { id: number; key: string; name?: string; steps: Step[]; taken?: { person: number; by: string; at: number; accesses: number[] } }
/** The lambings as they are. `number` rises with every change. `undone`: the steps taken back. */
export type State = { number: number; lambings: Lambing[]; undone: { key: string; lambing: number; step: number }[] }

export type Actor = { person: number } | 'camera'

/** What each action takes. `at` is the moment it is about. */
export type Inputs = {
  start: { key: string; at: number; name?: string }
  water_bag: { key: string; at: number; lambing: number }
  /** `lambing`: the one whose page it was logged on. The rest counts only from the camera: the picture before it, and how many were seen at once. */
  lamb: { key: string; at: number; lambing?: number; from?: number; lambs?: number }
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
  | { do: 'open'; key: string; name?: string; takenBy?: number }
  | { do: 'step'; lambing: number | string; kind: StepKind; at: number; from?: number; late?: boolean; key: string }
  /** A lamb the camera found is one a person has logged already. */
  | { do: 'match'; step: number; key: string }
  /** A lamb a person logs is a mark too, with the same key (ADR 0005). */
  | { do: 'mark'; key: string; at: number }
  | { do: 'undo' | 'redo'; lambing: number; key: string; step?: number }
  | { do: 'time'; lambing: number; step: number; at: number; from?: number; late: boolean; by: number | null }
  | { do: 'name'; lambing: number; name: string | null }
  | { do: 'take'; lambing: number; person: number }
  | { do: 'give_back'; lambing: number }
  | { do: 'alert'; lambing: number | string; key: string; title: string; body: string }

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
const lastOf = ({ steps }: Lambing) => inOrder(steps).at(-1)
const isUnderWay = (lambing: Lambing) => lambing.steps.length > 0 && !lambing.steps.some(({ kind }) => kind === 'finished')
/** When something was last logged on a lambing, whenever it was about. */
const loggedLast = ({ steps }: Lambing) => Math.max(...steps.map(({ madeAt }) => madeAt))
/** A lambing with no step left but «Ferdig» is taken back. */
const isThere = ({ steps }: Lambing) => steps.some(({ kind }) => kind !== 'finished')
/** The first moment it can have been. */
export const earliest = ({ at, from = at }: Pick<Step, 'at' | 'from'>) => from
const minuteOf = (at: number) => Math.floor(at / MINUTE)

/** Where a lamb goes when nobody has said: the lambing where something was logged last, or none. */
function belongsTo(lambings: Lambing[], at: number, late: boolean) {
  const mine = lambings.filter(isUnderWay).sort((a, b) => loggedLast(b) - loggedLast(a))
    .find((lambing) => !late || lastOf(lambing)!.late) // never a lamb from the night on the ewe that is lambing in the morning
  return mine && Math.abs(at - lastOf(mine)!.at) <= TOGETHER ? mine : undefined
}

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

function lamb({ lambings }: State, who: Actor, input: Inputs['lamb'], now: number): Write[] | Refused {
  const camera = who === 'camera'
  const { key, lambing: id } = input
  const at = Math.min(input.at, now) // a phone's clock can be ahead
  const { from, lambs = 1 } = camera ? input : {}
  const late = now - at > LATE
  const given = id === undefined ? undefined : lambings.find((one) => one.id === id)
  if (id !== undefined && !given) return { refused: 'unknown' }
  if (given && !isUnderWay(given)) return { refused: 'finished' }

  const writes: Write[] = camera ? [] : [{ do: 'mark', key, at: input.at }]
  // Two people marked the same picture: that is one lamb.
  if (!camera && id === undefined && lambings.some(({ steps }) => steps.some((step) => step.kind === 'lamb' && step.at === at))) return writes
  let left = lambs
  if (camera) {
    // The farmer often taps before two looks have seen it.
    const own = lambings.flatMap(({ steps }) => steps).filter((step) => step.kind === 'lamb' && !step.camera && !step.sighting && step.at >= at - LATE)
    for (const step of own.slice(0, left)) writes.push({ do: 'match', step: step.id, key })
    left -= writes.length
    if (!left) return writes
  }
  const there = given ?? belongsTo(lambings, at, late)
  if (!there) writes.push({ do: 'open', key, takenBy: camera ? undefined : who.person })
  const lambing = there?.id ?? key
  for (let i = 0; i < left; i++) writes.push({ do: 'step', lambing, kind: 'lamb', at, from, late, key })
  if (camera) writes.push({ do: 'alert', lambing, key, ...lambAlert(left, from, at) })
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
    if (input.key && (undone.some(({ key }) => key === input.key) || withKey(input.key).length)) return []
  }
  switch (name) {
    case 'lamb': return lamb(state, who, input, now)
    case 'start': {
      const { key, at, name: called } = input as Inputs['start']
      return [{ do: 'open', key, name: clean(called), takenBy: (who as { person: number }).person }, { do: 'step', lambing: key, kind: 'started', at, key }]
    }
    case 'water_bag': case 'finish': {
      const { key, at, lambing } = input as Inputs['finish']
      const mine = lambings.find(({ id }) => id === lambing)
      if (!mine || !isThere(mine)) return { refused: 'unknown' }
      const last = lastOf(mine)!, kind = name === 'finish' ? 'finished' : name
      if (mine.steps.some((step) => step.kind === kind)) return [] // the first one counts, when two phones log it
      if (!isUnderWay(mine)) return { refused: 'finished' }
      if (kind === 'water_bag' && mine.steps.some((step) => step.kind === 'lamb')) return { refused: 'out of order' }
      return [{ do: 'step', lambing, kind, at: Math.max(at, last.at), key }]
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
      if (name === 'give_back') return mine.taken?.person === person ? [{ do: 'give_back', lambing: mine.id }] : []
      if (mine.taken) return mine.taken.person === person ? [] : { refused: 'taken' }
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
  taken?: { by: string; at: number; mine: boolean }
}
/** As the receiver has it. `accesses`: the phones of the one who has taken it, so that each phone can be told «Du» without asking the database. */
export type Copied = Omit<Shown, 'taken'> & { taken?: { by: string; at: number; accesses: number[] } }

/** A lambing without a name is called by when it began. */
export const nameOf = ({ name, steps }: Pick<Lambing, 'name' | 'steps'>) => name ?? `Lamming ${timeOf(inOrder(steps)[0].at)}`

/** «Fjøset» forgets one nobody has logged on for a day. It is under way on «Fødsler» until somebody ends it. */
const isOnBarn = (lambing: Lambing, now: number) => isUnderWay(lambing) && lastOf(lambing)!.at > now - 24 * HOUR

/** The lambings under way, the one where something was logged last first. */
export function underWay({ lambings }: State, now: number): Copied[] {
  return lambings.filter((lambing) => isOnBarn(lambing, now)).sort((a, b) => loggedLast(b) - loggedLast(a)).map((lambing) => {
    const steps = inOrder(lambing.steps), lambs = steps.filter(({ kind }) => kind === 'lamb'), last = lambs.at(-1) ?? steps.at(-1)!
    return {
      id: lambing.id, name: nameOf(lambing), lambs: lambs.length, steps: steps.map(({ kind, at, from, late, madeAt }) => ({ kind, at, from, late, madeAt })),
      by: last.camera ? null : last.by ?? '', seen: last.camera ? last.key : undefined, picture: last.picture,
      taken: lambing.taken && { by: lambing.taken.by, at: lambing.taken.at, accesses: lambing.taken.accesses },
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
