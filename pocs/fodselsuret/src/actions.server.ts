import type { Step } from './clock'
import { database, type Statement } from './db.server'
import { NAME_LENGTH } from './name'

/** Who acts. The server decides it from how the caller got in, never from the input. */
export type Actor = 'farm' | 'camera'

/** The last step of a lambing, which says why another one was refused. */
export type LastStep = { kind: Step['kind'] | 'finished'; at: number }

/** A rule said no, so sending the same again at once changes nothing. `last` is there when it never will. */
export class Refused extends Error {
  constructor(message: string, readonly last?: LastStep) {
    super(message)
  }
}

type Action<Input> = {
  actors: Actor[]
  /** Throws when the input is not what the action takes. */
  check: (input: Input) => Input
  /** The lambing to lock, for an action on one that is there. */
  locks?: (input: Input) => number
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
function checkTime(at: number) {
  if (!Number.isFinite(at)) throw new Error('Expected a time')
}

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
    // Safe to repeat: the same key is the same lambing.
    change: `started as (insert into lambing (key, name) select $2::uuid, $3
        where date_trunc('minute', $4::timestamptz) <= date_trunc('minute', $1::timestamptz)
        on conflict (key) do nothing returning id),
      change as (insert into step (lambing_id, kind, at) select id, 'started', $4::timestamptz from started returning lambing_id)`,
    values: ({ key, name, at }) => [key, name, new Date(at).toISOString()],
    saved: ({ key }) => ['select id from lambing where key = $1', [key]],
  }),
  water_bag: action<{ id: number; key: string; at: number }>({
    actors: ['farm'],
    check: ({ id, key, at }) => {
      checkId(id)
      checkKey(key)
      checkTime(at)
      return { id, key, at }
    },
    locks: ({ id }) => id,
    // Not before the step before it, by the minute, and not on a finished lambing.
    change: `change as (insert into step (lambing_id, kind, key, at)
      select $2::int, 'water_bag', $3::uuid, $4::timestamptz
      from (select kind, at from step where lambing_id = $2::int order by id desc limit 1) last
      where last.kind <> 'finished'
        and date_trunc('minute', $4::timestamptz) between date_trunc('minute', last.at) and date_trunc('minute', $1::timestamptz)
      on conflict do nothing returning lambing_id)`,
    values: ({ id, key, at }) => [id, key, new Date(at).toISOString()],
    saved: ({ id, key }) => ['select id from step where key = $1 and lambing_id = $2', [key, id]],
  }),
  finish: action<{ id: number; at: number }>({
    actors: ['farm'],
    check: ({ id, at }) => {
      checkId(id)
      checkTime(at)
      return { id, at }
    },
    locks: ({ id }) => id,
    // Not before the step before it, by the minute: the other phone's newer step may have started a clock.
    // The first one saved counts, when both phones finish it.
    change: `change as (insert into step (lambing_id, kind, at)
      select $2::int, 'finished', $3::timestamptz
      from (select kind, at from step where lambing_id = $2::int order by id desc limit 1) last
      where last.kind <> 'finished'
        and date_trunc('minute', $3::timestamptz) between date_trunc('minute', last.at) and date_trunc('minute', $1::timestamptz)
      on conflict do nothing returning lambing_id)`,
    values: ({ id, at }) => [id, new Date(at).toISOString()],
    saved: ({ id }) => [`select id from step where lambing_id = $1 and kind = 'finished'`, [id]],
  }),
}

type Actions = typeof actions
export type Input<Name extends keyof Actions> = Parameters<Actions[Name]['check']>[0]

/** The only way to change a lambing. The change and its log row are one statement, so neither is saved without the other. */
export async function runAction<Name extends keyof Actions>(name: Name, actor: Actor, input: Input<Name>) {
  const { actors, check, locks, change, values, saved } = actions[name] as unknown as Action<Input<Name>>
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
  // Not for a time in the future on an ongoing lambing: that one can be saved later.
  const last: Statement[] = locks
    ? [[`select kind, extract(epoch from at)::float8 * 1000 as at from (select kind, at from step where lambing_id = $1 order by id desc limit 1) last
         where kind = 'finished' or date_trunc('minute', $2::timestamptz) <= date_trunc('minute', $3::timestamptz)`, [locks(checked), new Date(checked.at).toISOString(), params[0]]]]
    : []
  const [found, [reason] = []] = (await (await database()).transaction([...lock, save, saved(checked), ...last])).slice(lock.length + 1)
  if (!found.length) throw new Refused(`${name} was refused${locks ? ` for lambing ${locks(checked)}` : ''}`, reason as LastStep | undefined)
}
