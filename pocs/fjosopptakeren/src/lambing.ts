import { clockTime, HOUR, MINUTE, timeOf } from './times'

// Every rule about lambings (ADR 0005). It knows no server and no page: the lambings as they are, an action and the time in;
// what to write, or why not, out. `actions.server.ts` reads and writes, and the one-file journey plays it.

export type StepKind = 'started' | 'water_bag' | 'lamb' | 'finished'
/** One thing logged. `from`: it came between two pictures, and this is the first of them. `late`: a lamb logged more than an hour after it came, so no clock runs. `key`: the tap, the mark or the sighting it came with. */
export type Step = { id: number; lambing: number; kind: StepKind; at: number; from?: number; late?: boolean; key?: string; camera?: boolean; by?: string; sighting?: string; picture?: string }
export type Lambing = { id: number; key: string; name?: string; steps: Step[]; taken?: { person: number; by: string; at: number; accesses: number[] } }
/** The lambings as they are. `number` rises with every change. `undone`: what is taken back. */
export type State = { number: number; lambings: Lambing[]; undone: { key: string; lambing: number }[] }

export type Actor = { person: number } | 'camera'

/** What each action takes. `at` is the moment it is about. */
export type Inputs = {
  start: { key: string; at: number; name?: string }
  /** `lambing`: the one whose page it was logged on. The rest only from the camera: the picture before it, and how many were seen at once. */
  lamb: { key: string; at: number; lambing?: number; from?: number; lambs?: number }
  take: { lambing: number }
  give_back: { lambing: number }
  /** The key names a tap, a mark or a sighting, and all that came with it goes. */
  take_back: { key: string }
  put_back: { key: string }
}
export type ActionName = keyof Inputs

/** A change to store. `lambing` is the id of one that is there, or the key of the one opened in the same go. */
export type Write =
  | { do: 'open'; key: string; name?: string; takenBy?: number }
  | { do: 'step'; lambing: number | string; kind: StepKind; at: number; from?: number; late?: boolean; key: string }
  /** A lamb the camera found is one a person has logged already. */
  | { do: 'match'; step: number; key: string }
  | { do: 'undo' | 'redo'; lambing: number; key: string }
  | { do: 'take'; lambing: number; person: number }
  | { do: 'give_back'; lambing: number }
  | { do: 'alert'; lambing: number | string; key: string; title: string; body: string }

/** A rule said no, so the same again changes nothing. */
export type Refused = { refused: 'finished' | 'taken' | 'unknown' | 'future' | 'not the camera’s' }

/** A lamb belongs to the lambing where something was logged last, when that is no further from it than this. */
const TOGETHER = 3 * HOUR
/** From this long after a lamb came no clock starts, and a find this soon after a person's own is the same lamb. */
const LATE = HOUR
/** Clocks differ a little between machines. */
const AHEAD = MINUTE

/** By the minute they are about, then as they were logged. The last one decides the clock. */
export const inOrder = (steps: Step[]) => [...steps].sort((a, b) => Math.floor(a.at / MINUTE) - Math.floor(b.at / MINUTE) || a.id - b.id)
const lastOf = ({ steps }: Lambing) => inOrder(steps).at(-1)
const isUnderWay = (lambing: Lambing) => lambing.steps.length > 0 && !lambing.steps.some(({ kind }) => kind === 'finished')
/** The step of a lambing that was logged last, whenever it was about. */
const loggedLast = ({ steps }: Lambing) => Math.max(...steps.map(({ id }) => id))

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

function lamb({ lambings }: State, who: Actor, { key, at, lambing: id, from, lambs = 1 }: Inputs['lamb'], now: number): Write[] | Refused {
  const late = now - at > LATE
  const camera = who === 'camera'
  const given = id === undefined ? undefined : lambings.find((one) => one.id === id)
  if (id !== undefined && !given) return { refused: 'unknown' }
  if (given && !isUnderWay(given)) return { refused: 'finished' }

  const writes: Write[] = []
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
    if (input.at > now + AHEAD) return { refused: 'future' }
    if (undone.some(({ key }) => key === input.key) || withKey(input.key).length) return []
  }
  switch (name) {
    case 'lamb': return lamb(state, who, input, now)
    case 'start': {
      const { key, at, name: called } = input as Inputs['start']
      return [{ do: 'open', key, name: called, takenBy: (who as { person: number }).person }, { do: 'step', lambing: key, kind: 'started', at, key }]
    }
    case 'take': case 'give_back': {
      const mine = lambings.find(({ id }) => id === input.lambing)
      const { person } = who as { person: number }
      if (!mine || !mine.steps.length) return { refused: 'unknown' }
      if (name === 'give_back') return mine.taken?.person === person ? [{ do: 'give_back', lambing: mine.id }] : []
      if (mine.taken) return mine.taken.person === person ? [] : { refused: 'taken' }
      return isUnderWay(mine) ? [{ do: 'take', lambing: mine.id, person }] : { refused: 'finished' }
    }
    case 'take_back': return withKey(input.key).map(({ id }) => ({ do: 'undo', lambing: id, key: input.key }))
    case 'put_back': return undone.filter(({ key }) => key === input.key).map(({ lambing }) => ({ do: 'redo', lambing, key: input.key }))
  }
}

/** What a page shows of a lambing. It is what the receiver keeps, so it holds no more than «Fjøset» and the lambing's own page need. */
export type Shown = {
  id: number
  name: string
  lambs: number
  steps: Pick<Step, 'kind' | 'at' | 'from' | 'late'>[]
  /** Who logged the last lamb, or null for the camera. */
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

/** The lambings under way, the one where something was logged last first. */
export function underWay({ lambings }: State, now: number): Copied[] {
  return lambings.filter((lambing) => isUnderWay(lambing) && lastOf(lambing)!.at > now - 24 * HOUR).sort((a, b) => loggedLast(b) - loggedLast(a)).map((lambing) => {
    const steps = inOrder(lambing.steps), lambs = steps.filter(({ kind }) => kind === 'lamb'), last = lambs.at(-1) ?? steps.at(-1)!
    return {
      id: lambing.id, name: nameOf(lambing), lambs: lambs.length, steps: steps.map(({ kind, at, from, late }) => ({ kind, at, from, late })),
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
