import { lambAlertsAreOn, sendDue, tellWhoTookIt } from './alerts.server'
import type { UnderWay } from './api'
import { read, transact, type Statement } from './db.server'
import { decide, nameOf, seenBy, underWay, type ActionName, type Actor, type Inputs, type Refused as Why, type State, type Write } from './lambing'
import { farmCamera, giveLambings } from './receiver.server'

/** A rule said no, so sending the same again changes nothing. */
export class Refused extends Error {
  constructor(readonly why: Why['refused']) {
    super(`Refused: ${why}`)
  }
}

const ms = (time: string) => `extract(epoch from ${time})::float8 * 1000`

/** The lambings as they are, and the person with this access. One question, so all of it is from the same moment. */
async function readState(access?: number): Promise<State & { person: number | null }> {
  const [found] = await read(
    'The lambings are not read',
    `select (select number::float8 from farm) as number,
      (select person.id from access join person on person.id = person_id where access.id = $1 and removed_at is null) as person,
      coalesce((select json_agg(json_strip_nulls(json_build_object('id', l.id, 'key', l.key, 'name', l.name,
        'taken', case when taken_by is not null then json_build_object('person', taken_by, 'by', p.name, 'at', ${ms('taken_at')}, 'accesses', coalesce((select json_agg(id) from access where person_id = taken_by), '[]')) end,
        'steps', coalesce((select json_agg(json_strip_nulls(json_build_object('id', s.id, 'lambing', s.lambing_id, 'kind', s.kind, 'at', ${ms('s.at')}, 'from', ${ms('s.from_at')}, 'late', s.late, 'key', s.key,
          'camera', s.actor = 'camera', 'by', who.name, 'sighting', s.sighting, 'picture', seen.picture)))
          from step s left join person who on who.id = s.person_id left join sighting seen on seen.key = s.sighting where s.lambing_id = l.id), '[]'))))
        from lambing l left join person p on p.id = taken_by), '[]') as lambings,
      coalesce((select json_agg(distinct jsonb_build_object('key', key, 'lambing', lambing_id)) from undone_step where key is not null), '[]') as undone`,
    [access ?? null],
  )
  return found as State & { person: number | null }
}

const time = (at: number | undefined) => (at === undefined ? null : new Date(at).toISOString())
/** SQL for a lambing given by its id, or by the key of the one opened in the same go. */
const lambingIs = (n: number, lambing: number | string) => (typeof lambing === 'number' ? `$${n}::int` : `(select id from lambing where key = $${n}::uuid)`)
const STEP = 'id, lambing_id, kind, at, from_at, late, key, actor, person_id, corrected_by, sighting, made_at'

/** The statements that store one change. `sighting`: the key of what the camera saw, when it acts. */
function toStatements(write: Write, actor: 'person' | 'camera', person: number | null, sighting: string | null): Statement[] {
  switch (write.do) {
    case 'open': return [['insert into lambing (key, name, taken_by, taken_at) values ($1, $2, $3::int, case when $3::int is not null then now() end)', [write.key, write.name ?? null, write.takenBy ?? null]]]
    case 'step': return [[`insert into step (lambing_id, kind, at, from_at, late, key, actor, person_id, sighting) values (${lambingIs(1, write.lambing)}, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [write.lambing, write.kind, time(write.at), time(write.from), write.late ?? false, write.key, actor, person, sighting]]]
    case 'match': return [['update step set sighting = $2 where id = $1', [write.step, write.key]]]
    case 'undo': return [
      [`with gone as (delete from step where key = $1 and lambing_id = $2 returning ${STEP}) insert into undone_step (${STEP}) select ${STEP} from gone`, [write.key, write.lambing]],
      ['update alert set stopped_at = now() where key = $1 and stopped_at is null', [write.key]],
    ]
    case 'redo': return [[`with back as (delete from undone_step where key = $1 and lambing_id = $2 returning ${STEP}) insert into step (${STEP}) select ${STEP} from back`, [write.key, write.lambing]]]
    case 'take': return [
      ['update lambing set taken_by = $2, taken_at = now() where id = $1', [write.lambing, write.person]],
      ['update alert set answered_by = $2, answered_at = now(), stopped_at = now() where lambing_id = $1 and stopped_at is null', [write.lambing, write.person]],
    ]
    case 'give_back': return [['update lambing set taken_by = null, taken_at = null where id = $1', [write.lambing]]]
    case 'alert': return [[`insert into alert (lambing_id, key, moment, title, body, picture) values (${lambingIs(1, write.lambing)}, $2, 'born', $3, $4, (select picture from sighting where key = $2))`, [write.lambing, write.key, write.title, write.body]]]
  }
}

const isUuid = (key: unknown) => typeof key === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(key)
/** Throws for anything that is not what the action takes. */
function check(name: ActionName, input: any) {
  const wants = { start: 'key at', lamb: 'key at', take: 'lambing', give_back: 'lambing', take_back: 'key', put_back: 'key' }[name]?.split(' ')
  const isInt = (value: unknown) => Number.isInteger(value) && (value as number) > 0
  if (!wants || typeof input !== 'object' || !input) throw new Error('Not an action')
  if (wants.includes('key') && !isUuid(input.key)) throw new Error('Expected a UUID as key')
  if (wants.includes('at') && !(isInt(input.at) && input.at < Date.UTC(10_000, 0))) throw new Error('Expected a time')
  if ((wants.includes('lambing') || input.lambing !== undefined) && !(isInt(input.lambing) && input.lambing < 2 ** 31)) throw new Error('Expected a lambing id')
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.length > 40)) throw new Error('Expected a name')
}

/** The number is another than the one that was read: somebody changed the lambings meanwhile. */
const isBehind = (error: unknown) => (error as { code?: string }).code === '22012'

/** What the camera saw, stored with what it led to. */
export type Sighting = { key: string; from?: number; at: number; pictureBefore?: string; picture: string; lambs: number }
const storeSighting = ({ key, from, at, pictureBefore, picture, lambs }: Sighting, told: boolean): Statement =>
  ['insert into sighting (key, camera, from_at, at, picture_before, picture, lambs, told) values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing', [key, farmCamera(), time(from), time(at), pictureBefore ?? null, picture, lambs, told]]

/**
 * The only way to change a lambing (ADR 0005). It reads them, asks the rules, and saves the change, its row in the log and a new number
 * together, or nothing. When somebody else saved meanwhile it starts again. Afterwards the alerts are sent and the receiver is told.
 */
export async function runAction<Name extends ActionName>(name: Name, actor: { access: number } | 'camera', input: Inputs[Name], sighting?: Sighting): Promise<State> {
  check(name, input)
  const access = actor === 'camera' ? undefined : actor.access
  for (let tries = 1; ; tries++) {
    const state = await readState(access)
    if (actor !== 'camera' && state.person === null) throw new Error('Nobody who is in')
    const who: Actor = actor === 'camera' ? 'camera' : { person: state.person! }
    const writes = decide(state, name, who, input, Date.now())
    if ('refused' in writes) throw new Refused(writes.refused)
    if (!writes.length) return state
    const kind = actor === 'camera' ? 'camera' : 'person'
    const lambing = writes.map((write) => ('lambing' in write ? write.lambing : 'step' in write ? state.lambings.find(({ steps }) => steps.some(({ id }) => id === write.step))!.id : write.key)).at(-1)!
    try {
      await transact([
        // By the clock too, so a new database never starts below what the receiver has. Without the number that was read, it divides by 0 and nothing is saved.
        ['with moved as (update farm set number = greatest(number + 1, (extract(epoch from clock_timestamp()) * 1000)::bigint) where number = $1 returning 1) select 1 / (select count(*) from moved)', [state.number]],
        ...(sighting ? [storeSighting(sighting, true)] : []),
        ...writes.flatMap((write) => toStatements(write, kind, state.person, sighting?.key ?? null)),
        [`insert into action_log (action, actor, person_id, lambing_id) values ($1, $2, $3, ${lambingIs(4, lambing)})`, [name, kind, state.person, lambing]],
      ])
    } catch (error) {
      if (isBehind(error) && tries < 5) continue
      console.error('The lambing is not changed:', (error as { code?: string }).code ?? (error as Error).name)
      throw new Error('The lambing is not changed')
    }
    const after = await readState(access)
    await afterwards(name, after, state.person, input)
    return after
  }
}

/** What others are to know of a change. None of it can undo the change, and the log has what failed. */
async function afterwards(name: ActionName, state: State, person: number | null, input: any) {
  const mine = name === 'take' ? state.lambings.find(({ id }) => id === input.lambing) : undefined
  await Promise.allSettled([
    tellReceiver(state),
    mine?.taken && tellWhoTookIt(person!, mine.taken.by, { id: mine.id, name: nameOf(mine) }, mine.taken.at),
  ])
}

// Debt: a receiver that could not be told is told with the next change only, and no clock is set on it yet.
const tellReceiver = (state: State) => giveLambings({ number: state.number, next: null, lambings: underWay(state, Date.now()) })

/** The lambings as a phone sees them. */
export const toTold = (state: State, access: number): UnderWay => ({ number: state.number, lambings: seenBy(access, underWay(state, Date.now())) })

/** The receiver has found a new lamb. With lamb alerts off it is only noted. True when everybody knows, so that the receiver need not ask again. */
export async function lambSeen(sighting: Sighting): Promise<boolean> {
  if (!lambAlertsAreOn()) {
    await transact([storeSighting(sighting, false)])
    return true
  }
  const { key, at, from, lambs } = sighting
  await runAction('lamb', 'camera', { key, at, from, lambs }, sighting)
  const [isSent, state] = [await sendDue(), await readState()]
  await tellReceiver(state)
  return isSent
}
