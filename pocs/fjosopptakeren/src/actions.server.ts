import { runClock, settle } from './alarm.server'
import { lambAlertsAreOn, tellWhoTookIt } from './alerts.server'
import type { UnderWay } from './api'
import { read, transact, type Statement } from './db.server'
import { decide, nameOf, seenBy, touchedBy, underWay, type ActionName, type Actor, type Inputs, type Refused as Why, type State, type Write } from './lambing'
import { isBehind, nextNumber, readState } from './lambings.server'
import { farmCamera } from './receiver.server'

/** A rule said no, so sending the same again changes nothing. */
export class Refused extends Error {
  constructor(readonly why: Why['refused']) {
    super(`Refused: ${why}`)
  }
}

const time = (at: number | undefined) => (at === undefined ? null : new Date(at).toISOString())
/** SQL for a lambing given by its id, or by the key of the one opened in the same go. */
const lambingIs = (n: number, lambing: number | string) => (typeof lambing === 'number' ? `$${n}::int` : `(select id from lambing where key = $${n}::uuid)`)
const MARK = 'id, camera, kind, at, made_at, person_id, key'
const STEP = 'id, lambing_id, kind, at, from_at, late, key, actor, person_id, corrected_by, sighting, made_at'

const stopAlerts = (lambings: number[]): Statement => ['update alert set stopped_at = now() where lambing_id = any($1::int[]) and stopped_at is null', [lambings]]
/** After a step or its time has changed: when the clock that now runs began. The same order as `inOrder`. */
export const SET_CLOCKS: Statement = [`update lambing set clock_step = last.id, clock_from = last.at, clock_at = now()
  from (select distinct on (lambing_id) lambing_id, id, at from step order by lambing_id, date_trunc('minute', at) desc, id desc) last
  where lambing.id = lambing_id and (clock_step, clock_from) is distinct from (last.id, last.at)`]

/** The statements that store one change. `sighting`: the key of what the camera saw, when it acts. */
export function toStatements(write: Write, actor: 'person' | 'camera', person: number | null, sighting: string | null): Statement[] {
  switch (write.do) {
    case 'open': return [['insert into lambing (key, name, taken_by, taken_at, name_key) values ($1, $2, $3::int, case when $3::int is not null then now() end, $4)', [write.key, write.name ?? null, write.takenBy ?? null, write.isNameOfStep && write.name ? write.key : null]]]
    case 'step': return [[`insert into step (lambing_id, kind, at, from_at, late, key, actor, person_id, sighting) values (${lambingIs(1, write.lambing)}, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [write.lambing, write.kind, time(write.at), time(write.from), write.late ?? false, write.key, actor, person, sighting]]]
    case 'match': return [['update step set sighting = $2 where id = $1', [write.step, write.key]]]
    // A mark of the same moment that is there already, from before or another phone, is the same mark.
    case 'mark': return [[`insert into mark (camera, kind, at, person_id, key) values ($1, 'lamb', $2, $3, $4) on conflict (camera, kind, at) do update set key = coalesce(mark.key, excluded.key)`, [farmCamera(), time(write.at), person, write.key]]]
    case 'time': return [['update step set at = $2, from_at = $3, late = $4, corrected_by = $5 where id = $1', [write.step, time(write.at), time(write.from), write.late, write.by]]]
    case 'name': return [['update lambing set name = $2, name_key = $3 where id = $1', [write.lambing, write.name, write.key ?? null]]]
    case 'undo': return [
      [`with gone as (delete from step where key = $1 and lambing_id = $2 and ($3::int is null or id = $3::int) returning ${STEP}) insert into undone_step (${STEP}) select ${STEP} from gone`, [write.key, write.lambing, write.step ?? null]],
      ...(write.step === undefined ? [[`with gone as (delete from mark where key = $1 returning ${MARK}) insert into undone_mark (${MARK}) select ${MARK} from gone`, [write.key]] as Statement] : []),
    ]
    case 'redo': return [
      [`with back as (delete from undone_step where key = $1 and lambing_id = $2 and ($3::int is null or id = $3::int) returning ${STEP}) insert into step (${STEP}) select ${STEP} from back`, [write.key, write.lambing, write.step ?? null]],
      [`with back as (delete from undone_mark where key = $1 returning ${MARK}) insert into mark (${MARK}) overriding system value select ${MARK} from back on conflict do nothing`, [write.key]],
    ]
    case 'take': return [
      ['update lambing set taken_by = $2, taken_at = now() where id = $1', [write.lambing, write.person]],
      ['update alert set answered_by = $2, answered_at = now(), stopped_at = now() where lambing_id = $1 and stopped_at is null', [write.lambing, write.person]],
    ]
    case 'give_back': return [
      ['update lambing set taken_by = null, taken_at = null where id = $1', [write.lambing]],
      // One that rang is called off, and rings anew.
      ['update alert set answered_by = null, answered_at = null, stopped_at = null, receipt = null, rings = false where id = any($1::int[]) and not rings', [write.reopen]],
    ]
    case 'due': return [
      ...(write.missed ? [] : [stopAlerts([write.lambing])]),
      [`insert into alert (lambing_id, key, moment, due_at, title, body, stopped_at, not_sent) values ($1, $2, $3, $4, $5, $6, case when $7::boolean then now() end, case when $7::boolean then 'missed' end) on conflict do nothing`,
        [write.lambing, write.key, write.moment, time(write.at), write.title, write.body, write.missed]],
    ]
    case 'alert': return [[`insert into alert (lambing_id, key, moment, title, body, picture) values (${lambingIs(1, write.lambing)}, $2, 'born', $3, $4, (select picture from sighting where key = $2))`, [write.lambing, write.key, write.title, write.body]]]
  }
}

const isUuid = (key: unknown) => typeof key === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(key)
/** Throws for anything that is not what the action takes. */
function check(name: ActionName, input: any) {
  const wants = ({
    start: 'key at', water_bag: 'key at', lamb: 'key at', confirm: 'key at', finish: 'lambing key at', set_time: 'step at', name: 'lambing',
    take: 'lambing', give_back: 'lambing', take_back: 'key', put_back: 'key',
  } satisfies Record<ActionName, string>)[name]?.split(' ')
  const isInt = (value: unknown) => Number.isInteger(value) && (value as number) > 0
  if (!wants || typeof input !== 'object' || !input) throw new Error('Not an action')
  if (wants.includes('key') && !isUuid(input.key)) throw new Error('Expected a UUID as key')
  for (const moment of ['at', 'from']) if ((wants.includes(moment) || input[moment] !== undefined) && !(isInt(input[moment]) && input[moment] < Date.UTC(10_000, 0))) throw new Error('Expected a time')
  for (const id of ['lambing', 'step']) if ((wants.includes(id) || input[id] !== undefined) && !(isInt(input[id]) && input[id] < 2 ** 31)) throw new Error(`Expected the id of a ${id}`)
  if (input.lambs !== undefined && !(isInt(input.lambs) && input.lambs < 100)) throw new Error('Expected how many')
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.length > 200)) throw new Error('Expected a name')
}

/** What the camera saw, stored with what it led to. */
export type Sighting = { key: string; from?: number; at: number; pictureBefore?: string; picture: string; lambs: number }
const storeSighting = ({ key, from, at, pictureBefore, picture, lambs }: Sighting, told: boolean): Statement =>
  ['insert into sighting (key, camera, from_at, at, picture_before, picture, lambs, told) values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing', [key, farmCamera(), time(from), time(at), pictureBefore ?? null, picture, lambs, told]]

/**
 * The only way to change a lambing (ADR 0005). It reads them, asks the rules, and saves the change, its row in the log and a new number
 * together, or nothing. When somebody else saved meanwhile it starts again. Afterwards the alerts are sent and the receiver is told. `isReady`: it knows when to
 * call next, so that the next alert comes.
 */
export async function runAction<Name extends ActionName>(name: Name, actor: { access: number } | 'camera', input: Inputs[Name], sighting?: Sighting): Promise<State & { isReady: boolean }> {
  check(name, input)
  const access = actor === 'camera' ? undefined : actor.access
  for (let tries = 1; ; tries++) {
    const state = await readState(access)
    if (actor !== 'camera' && state.person === null) throw new Error('Nobody who is in')
    const who: Actor = actor === 'camera' ? 'camera' : { person: state.person! }
    const writes = decide(state, name, who, input, Date.now())
    if ('refused' in writes) throw new Refused(writes.refused)
    if (!writes.length) return { ...state, isReady: true }
    const kind = actor === 'camera' ? 'camera' : 'person'
    const lambing = writes.map((write) => ('lambing' in write ? write.lambing : write.do === 'open' ? write.key : write.do === 'match' ? state.lambings.find(({ steps }) => steps.some(({ id }) => id === write.step))!.id : undefined)).findLast((one) => one !== undefined)
    try {
      await transact([
        nextNumber(state.number),
        ...(sighting ? [storeSighting(sighting, actor === 'camera')] : []),
        stopAlerts(touchedBy(writes)),
        ...writes.flatMap((write) => toStatements(write, kind, state.person, sighting?.key ?? null)),
        SET_CLOCKS,
        [`insert into action_log (action, actor, person_id, lambing_id) values ($1, $2, $3, ${lambing === undefined ? '$4::int' : lambingIs(4, lambing)})`, [name, kind, state.person, lambing ?? null]],
      ])
    } catch (error) {
      if (isBehind(error) && tries < 12) { // the marks that waited come all at once
        await new Promise((done) => setTimeout(done, Math.random() * 40 * tries))
        continue
      }
      console.error('The lambing is not changed:', (error as { code?: string }).code ?? (error as Error).name)
      throw new Error('The lambing is not changed')
    }
    const after = await readState(access), mine = name === 'take' ? after.lambings.find(({ id }) => id === (input as Inputs['take']).lambing) : undefined
    // What others are to know of it. None of it can undo the change, and the log has what failed.
    const [isReady] = await Promise.all([
      settle(after),
      mine?.taken && tellWhoTookIt(after.person!, mine.taken.by, { id: mine.id, name: nameOf(mine) }, mine.taken.at).catch(() => {}),
    ])
    return { ...after, isReady }
  }
}

/** The lambings as a phone sees them. */
export const toTold = (state: State & { isReady: boolean }, access: number): UnderWay => ({ number: state.number, lambings: seenBy(access, underWay(state, Date.now())), isReady: state.isReady })

/** The receiver has found a new lamb. With lamb alerts off it is only noted. True when everybody knows, so that the receiver need not ask again. */
export async function lambSeen(sighting: Sighting): Promise<boolean> {
  if (!lambAlertsAreOn()) {
    await transact([storeSighting(sighting, false)])
    return true
  }
  const { key, at, from, lambs } = sighting
  await runAction('lamb', 'camera', { key, at, from, lambs }, sighting)
  // `runAction` has alerted about it, unless it was asked before and not all of it got through.
  return runClock()
}

/** What a person says of a silent note: «Stemmer» logs the lamb, and with `isRight` null the answer is taken back. Safe to send twice. */
export async function answerNote(key: string, isRight: boolean | null, access: number): Promise<State & { isReady: boolean }> {
  if (!isUuid(key)) throw new Error('Expected a UUID as key')
  const [note] = await read('The note is not read', `select extract(epoch from at)::float8 * 1000 as at, extract(epoch from from_at)::float8 * 1000 as "from", lambs, picture from sighting where key = $1 and not told`, [key])
  if (!note) throw new Refused('unknown')
  const { at, from, lambs, picture } = note
  const state = isRight ? await runAction('confirm', { access }, { key, at, from: from ?? undefined, lambs }, { key, at, from: from ?? undefined, lambs, picture }) : await runAction('take_back', { access }, { key })
  await transact([
    ['update sighting set answer = $2 where key = $1', [key, isRight]],
    ...(isRight ? [] : [['update step set sighting = null where sighting = $1 and key is distinct from $1', [key]] as Statement]), // it was one a person had logged
  ])
  return state
}
