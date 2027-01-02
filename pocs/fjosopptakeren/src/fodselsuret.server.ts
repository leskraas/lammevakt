import { SET_CLOCKS } from './actions.server'
import { settle } from './alarm.server'
import { read, readElsewhere, transact } from './db.server'
import { isBehind, nextNumber, readState } from './lambings.server'

/** A lambing in Fødselsuret's database, with every time as the database writes it. */
type Old = { key: string; name: string; steps: OldStep[]; undone: OldStep[]; log: { action: string; actor: string; at: string }[] }
type OldStep = { id: number; kind: string; at: string; key: string }

/** `old`: how many there are in Fødselsuret, and `here` how many of them in Lammevakt. `left`: changed in Lammevakt since, so they stay as they are here. */
export type Copied = { old: number; here: number; left: string[] }

const SETTING = 'FODSELSURET_DATABASE_URL'
export const canCopy = () => !!(process.env[SETTING] ?? '').trim()

// A start has the lambing's own key. Another step without one is from before steps had keys, and gets the same one each time.
const stepsOf = (table: string) => `coalesce((select json_agg(json_build_object('id', s.id, 'kind', s.kind, 'at', s.at,
  'key', coalesce(s.key, case when s.kind = 'started' then l.key else md5(l.key::text || s.id)::uuid end)) order by s.id) from ${table} s where s.lambing_id = l.id), '[]')`

/** Those a person or the camera has changed in Lammevakt: what is copied has only the farm in its log. */
const changedHere = (keys: string[]) =>
  read(
    'The lambings are not read',
    `select key, coalesce(name, (select 'Lamming ' || to_char(min(at) at time zone 'Europe/Oslo', 'HH24:MI') from step where lambing_id = lambing.id), 'uten navn') as name
     from lambing where key = any($1::uuid[]) and exists (select 1 from action_log where lambing_id = lambing.id and actor <> 'farm') order by id`,
    [keys],
  ) as Promise<{ key: string; name: string }[]>

/**
 * Copies every lambing out of Fødselsuret, with its steps, what was undone and its log, and never changes anything there. Safe to run
 * again: one that nobody has changed here is made like the old one, and one that is changed is left and named.
 */
export async function copyLambings(): Promise<Copied> {
  const [[{ all }]] = await readElsewhere('Fødselsuret is not read', SETTING, [[
    `select coalesce(json_agg(json_build_object('key', l.key, 'name', l.name, 'steps', ${stepsOf('step')}, 'undone', ${stepsOf('undone_step')},
      'log', coalesce((select json_agg(json_build_object('action', action, 'actor', actor, 'at', at) order by id) from action_log where lambing_id = l.id), '[]')) order by l.id), '[]') as all from lambing l`,
  ]])
  const old = all as Old[], keys = old.map(({ key }) => key)
  for (let tries = 1; ; tries++) {
    const { number } = await readState()
    const changed = await changedHere(keys)
    const mine = old.filter(({ key }) => !changed.some((one) => one.key === key)), made = JSON.stringify(mine), copied = mine.map(({ key }) => key)
    const from = `jsonb_array_elements($1::jsonb) l join lambing on lambing.key = (l->>'key')::uuid`
    const into = (table: string, list: string, id: string) =>
      `insert into ${table} (${id ? 'id, ' : ''}lambing_id, kind, at, late, key, actor, made_at) select ${id}lambing.id, s->>'kind', (s->>'at')::timestamptz, false, (s->>'key')::uuid, 'farm', (s->>'at')::timestamptz
       from ${from}, jsonb_array_elements(l->'${list}') s order by (s->>'id')::int` // the order they were logged in, across the lambings too
    try {
      await transact([
        nextNumber(number),
        [`insert into lambing (key, name) select (l->>'key')::uuid, nullif(l->>'name', '') from jsonb_array_elements($1::jsonb) with ordinality as one(l, n) order by n on conflict (key) do update set name = excluded.name`, [made]],
        ['delete from step using lambing where lambing.id = lambing_id and lambing.key = any($1::uuid[])', [copied]],
        ['delete from undone_step using lambing where lambing.id = lambing_id and lambing.key = any($1::uuid[])', [copied]],
        [into('step', 'steps', ''), [made]],
        [into('undone_step', 'undone', `nextval(pg_get_serial_sequence('step', 'id')), `), [made]],
        // The log is only ever added to.
        [`insert into action_log (action, actor, lambing_id, at) select a->>'action', 'farm', lambing.id, (a->>'at')::timestamptz from ${from}, jsonb_array_elements(l->'log') with ordinality as one(a, n)
          where not exists (select 1 from action_log there where there.lambing_id = lambing.id and there.actor = 'farm' and there.action = a->>'action' and there.at = (a->>'at')::timestamptz) order by (a->>'at')::timestamptz, n`, [made]],
        SET_CLOCKS, // from now on, so that a limit passed in Fødselsuret is not alerted about here
      ])
      break
    } catch (error) {
      if (isBehind(error) && tries < 5) continue
      console.error('The lambings are not copied:', (error as { code?: string }).code ?? (error as Error).name)
      throw new Error('The lambings are not copied')
    }
  }
  await settle(await readState())
  const [{ here }] = await read('The lambings are not counted', 'select count(*)::int as here from lambing where key = any($1::uuid[])', [keys])
  return { old: old.length, here, left: (await changedHere(keys)).map(({ name }) => name) }
}
