import { database, type Statement } from './db.server'
import { NAME_LENGTH } from './name'

/** Who acts. The server decides it from how the caller got in, never from the input. */
export type Actor = 'farm' | 'camera'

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
}

const action = <Input>(it: Action<Input>) => it

/** Everything that can change a lambing (ADR 0005). */
const actions = {
  start: action<{ key: string; name: string }>({
    actors: ['farm'],
    check: ({ key, name }) => {
      if (typeof key !== 'string' || key.length !== 36) throw new Error('Expected a UUID as key')
      if (typeof name !== 'string' || name.trim().length > NAME_LENGTH) throw new Error(`Expected a name of at most ${NAME_LENGTH} characters`)
      return { key, name: name.trim() }
    },
    // Safe to repeat: the same key is the same lambing.
    change: `started as (insert into lambing (key, name) values ($2, $3) on conflict (key) do nothing returning id),
      change as (insert into step (lambing_id, kind, at) select id, 'started', $1::timestamptz from started returning lambing_id)`,
    values: ({ key, name }) => [key, name],
  }),
  finish: action<number>({
    actors: ['farm'],
    check: (id) => {
      if (!Number.isInteger(id)) throw new Error('Expected a lambing id')
      return id
    },
    locks: (id) => id,
    // The first one counts, when both phones finish it.
    change: `change as (insert into step (lambing_id, kind, at) values ($2, 'finished', $1::timestamptz) on conflict do nothing returning lambing_id)`,
    values: (id) => [id],
  }),
}

type Actions = typeof actions
export type Input<Name extends keyof Actions> = Parameters<Actions[Name]['check']>[0]

/** The only way to change a lambing. The change and its log row are one statement, so neither is saved without the other. */
export async function runAction<Name extends keyof Actions>(name: Name, actor: Actor, input: Input<Name>) {
  const { actors, check, locks, change, values } = actions[name] as unknown as Action<Input<Name>>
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
  await (await database()).transaction([...lock, save])
}
