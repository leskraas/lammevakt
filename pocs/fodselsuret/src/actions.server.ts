import type { Step } from './clock'
import { database, type Statement } from './db.server'
import { NAME_LENGTH } from './name'

/** Who acts. The server decides it from how the caller got in, never from the input. */
export type Actor = 'farm' | 'camera'

/** The last step of a lambing. For a refused one it is the reason. */
export type LastStep = { id: number; kind: Step['kind'] | 'finished'; at: number }

/** Why an action can never be saved: the step that came last, or that the start of the lambing is undone. `at` is when that step was. */
export type Reason = LastStep | { kind: 'undone'; at: number }

/** A rule said no, so sending the same again at once changes nothing. `last` is there when it never will. */
export class Refused extends Error {
  constructor(message: string, readonly last?: Reason) {
    super(message)
  }
}

type Action<Input> = {
  actors: Actor[]
  /** Throws when the input is not what the action takes. */
  check: (input: Input) => Input
  /** The lambing to lock, for an action on one that is there. */
  locks?: (input: Input) => number
  /** What must hold for the last step of that lambing. Where it doesn't, the action can never be saved. Without one, a refusal is always for good. */
  rule?: string
  /**
   * The change, as the last parts of a `with`. Rules about the lambing stand here, because our code can't run
   * between the lock and the change. `change` gives the lambing's id, or no row when there is nothing to do.
   * $1 is the time; the values start at $2.
   */
  change: string
  values: (input: Input) => unknown[]
  /** Finds the change, saved now or by the same request before. No row means that a rule refused it. */
  saved: (input: Input) => Statement
}

const action = <Input>(it: Action<Input>) => it

function checkKey(key: string) {
  if (typeof key !== 'string' || key.length !== 36) throw new Error('Expected a UUID as key')
}
function checkId(id: number) {
  if (!Number.isInteger(id)) throw new Error('Expected a lambing id')
}
function checkStep(step: number) {
  if (!Number.isInteger(step)) throw new Error('Expected a step id')
}
function checkTime(at: number) {
  if (!Number.isFinite(at)) throw new Error('Expected a time')
}

const LAST = '(select id, kind, at from step where lambing_id = $2::int order by id desc limit 1) last'
const minute = (at: string) => `date_trunc('minute', ${at}::timestamptz)`
/** Two times compared by the minute. */
const notAfter = (one: string, other: string) => `${minute(one)} <= ${minute(other)}`

const ONGOING = `last.kind <> 'finished'`

/** A step after the start, with a key from the phone: sent twice, it is one step. */
const lambingStep = (kind: Exclude<LastStep['kind'], 'started'>, rule: string) =>
  action<{ id: number; key: string; at: number }>({
    actors: ['farm'],
    check: ({ id, key, at }) => {
      checkId(id)
      checkKey(key)
      checkTime(at)
      return { id, key, at }
    },
    locks: ({ id }) => id,
    rule,
    // Not before the step before it, by the minute: for a «Ferdig», the other phone's newer step may have started a clock.
    change: `change as (insert into step (lambing_id, kind, key, at)
      select $2::int, '${kind}', $3::uuid, $4::timestamptz
      from ${LAST} where ${rule} and ${notAfter('last.at', '$4')} and ${notAfter('$4', '$1')}
        and not exists (select from undone_step where key = $3::uuid)
      on conflict do nothing returning lambing_id)`,
    values: ({ id, key, at }) => [id, key, new Date(at).toISOString()],
    saved: ({ id, key }) => ['select id from step where key = $1 and lambing_id = $2 union all select id from undone_step where key = $1 and lambing_id = $2', [key, id]],
  })

/** Everything that can change a lambing (ADR 0005). `at` is the time of the tap, and never in the future, by the minute. */
const actions = {
  start: action<{ key: string; name: string; at: number }>({
    actors: ['farm'],
    check: ({ key, name, at }) => {
      checkKey(key)
      checkTime(at)
      if (typeof name !== 'string' || name.trim().length > NAME_LENGTH) throw new Error(`Expected a name of at most ${NAME_LENGTH} characters`)
      return { key, name: name.trim(), at }
    },
    // Safe to repeat: the same key is the same lambing, also when its start is undone.
    change: `started as (insert into lambing (key, name) select $2::uuid, $3
        where ${notAfter('$4', '$1')}
        on conflict (key) do nothing returning id),
      change as (insert into step (lambing_id, kind, at) select id, 'started', $4::timestamptz from started returning lambing_id)`,
    values: ({ key, name, at }) => [key, name, new Date(at).toISOString()],
    saved: ({ key }) => ['select id from lambing where key = $1', [key]],
  }),
  // Only right after the start: no second one, and none once there is a lamb, whatever its time.
  water_bag: lambingStep('water_bag', `last.kind = 'started'`),
  // One for each lamb.
  lamb: lambingStep('lamb', ONGOING),
  // The first one saved counts, when both phones finish it.
  finish: {
    ...lambingStep('finished', ONGOING),
    saved: ({ id, key }) => [`select id from step where lambing_id = $1 and kind = 'finished' union all select id from undone_step where key = $2 and lambing_id = $1`, [id, key]],
  } satisfies Action<{ id: number; key: string; at: number }>,
  /** Takes back one step, named by its id, and only while it is the last. Sent twice, it is one undo. */
  undo: action<{ id: number; step: number }>({
    actors: ['farm'],
    check: ({ id, step }) => {
      checkId(id)
      checkStep(step)
      return { id, step }
    },
    locks: ({ id }) => id,
    change: `change as (delete from step where id = $3::int and id = (select id from ${LAST}) returning *),
      moved as (insert into undone_step (id, lambing_id, kind, at, key) select id, lambing_id, kind, at, key from change)`,
    values: ({ id, step }) => [id, step],
    saved: ({ id, step }) => ['select id from undone_step where id = $1 and lambing_id = $2', [step, id]],
  }),
  /** Sets the time of one step, named by its id, and never past the steps logged before and after it. The same minute again is no change. */
  set_time: action<{ id: number; step: number; at: number }>({
    actors: ['farm'],
    check: ({ id, step, at }) => {
      checkId(id)
      checkStep(step)
      checkTime(at)
      return { id, step, at }
    },
    locks: ({ id }) => id,
    rule: ONGOING,
    change: `change as (update step set at = $4::timestamptz
      where id = $3::int and lambing_id = $2::int and ${minute('at')} <> ${minute('$4')} and ${notAfter('$4', '$1')}
        and exists (select from ${LAST} where ${ONGOING})
        and not exists (select from step other where other.lambing_id = $2::int
          and case when other.id < $3::int then not ${notAfter('other.at', '$4')} when other.id > $3::int then not ${notAfter('$4', 'other.at')} end)
      returning lambing_id)`,
    values: ({ id, step, at }) => [id, step, new Date(at).toISOString()],
    saved: ({ id, step, at }) => [`select id from step where id = $1 and lambing_id = $2 and ${minute('at')} = ${minute('$3')}`, [step, id, new Date(at).toISOString()]],
  }),
}

/** When the start of this lambing was, if it is taken back. That is for good: no step was left, and none can come after. */
async function undoneStart(id: number) {
  const { query } = await database()
  const [start] = await query(`select 'undone' as kind, extract(epoch from at)::float8 * 1000 as at from undone_step where lambing_id = $1 and kind = 'started'`, [id])
  return start as Reason | undefined
}

type Actions = typeof actions
export type Input<Name extends keyof Actions> = Parameters<Actions[Name]['check']>[0]

/** The only way to change a lambing. The change and its log row are one statement, so neither is saved without the other. Gives the lambing's last step, but none for a start. */
export async function runAction<Name extends keyof Actions>(name: Name, actor: Actor, input: Input<Name>): Promise<LastStep | undefined> {
  const { actors, check, locks, rule = 'true', change, values, saved } = actions[name] as unknown as Action<Input<Name>>
  if (!actors.includes(actor)) throw new Error(`${actor} may not run ${name}`)
  const checked = check(input)
  const params = [new Date().toISOString(), ...values(checked)]
  const n = params.length
  const save: Statement = [
    `with ${change}
     insert into action_log (action, actor, lambing_id, at) select $${n + 1}, $${n + 2}, lambing_id, $1::timestamptz from change`,
    [...params, name, actor],
  ]
  // The lock is a statement of its own: only the next one sees what another phone saved while this one waited.
  const lock: Statement[] = locks ? [['select from lambing where id = $1 for update', [locks(checked)]]] : []
  // Not for a time in the future where the rule holds: that one can be saved later. The parameters are in `change`'s order.
  const last: Statement[] = locks
    ? [[`select id, kind, extract(epoch from at)::float8 * 1000 as at from ${LAST} where not (${rule}) or ${notAfter('$3', '$1')}`, [params[0], locks(checked), 'at' in checked ? new Date(checked.at).toISOString() : params[0]]]]
    : []
  const [found, [lastStep] = []] = (await (await database()).transaction([...lock, save, saved(checked), ...last])).slice(lock.length + 1)
  if (!found.length) throw new Refused(`${name} was refused${locks ? ` for lambing ${locks(checked)}` : ''}`, (lastStep as LastStep | undefined) ?? (locks && (await undoneStart(locks(checked)))))
  return lastStep as LastStep | undefined
}
