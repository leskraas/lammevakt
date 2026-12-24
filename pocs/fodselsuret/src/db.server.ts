import { randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import type { LastStep } from './actions.server'
import type { Step } from './clock'

type Query = (sql: string, params?: unknown[]) => Promise<Record<string, any>[]>
export type Statement = [sql: string, params: unknown[]]
/** `transaction` saves every statement or none, and gives the rows of each. Each one sees what others saved before it began. */
type Database = { query: Query; transaction: (statements: Statement[]) => Promise<unknown[][]> }
/** The `id`s are the server's. */
export type Lambing = { id: number; key: string; name: string; steps: (Step & { id: number })[] }
/** A finished lambing. Its «Ferdig» stands apart, since no clock counts from it. */
export type Ended = Lambing & { end: LastStep }

// One statement behind a lock, so two servers starting at once can't collide.
// Each step is its own row. Kinds that may repeat stay out of the index.
// A database that has these keeps them as they are: a later change needs its own `alter`, or a new index name.
const SCHEMA = `do $$ begin
  perform pg_advisory_xact_lock(31);
  create table if not exists lambing (
    id int generated always as identity primary key,
    key uuid not null unique, -- made by the phone, so a start that is sent twice is one lambing
    name text not null
  );
  create table if not exists step (
    id int generated always as identity primary key,
    lambing_id int not null references lambing,
    kind text not null,
    at timestamptz not null
  );
  create unique index if not exists step_once on step (lambing_id, kind) where kind in ('started', 'finished');
  alter table step add column if not exists key uuid; -- made by the phone, so a step that is sent twice is one step
  create unique index if not exists step_key on step (key);
  create unique index if not exists water_bag_once on step (lambing_id) where kind = 'water_bag';
  create table if not exists action_log ( -- only ever added to
    id int generated always as identity primary key,
    action text not null,
    actor text not null,
    lambing_id int not null references lambing,
    at timestamptz not null -- when the action ran
  );
  create table if not exists undone_step ( -- moved here from step, so a step that is sent again stays undone. Only ever added to
    id int primary key, -- the one it had in step
    lambing_id int not null references lambing,
    kind text not null,
    at timestamptz not null,
    key uuid
  );
  create table if not exists code_tries ( -- one row, for the whole farm
    farm boolean primary key default true check (farm),
    wrong timestamptz[] not null default '{}', -- the wrong codes that still count
    refused_until timestamptz
  );
  insert into code_tries default values on conflict do nothing;
end $$`

let db: Promise<Database> | undefined

export const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next request tries again
    throw error
  }))

export function databaseAddress() {
  const url = (process.env.DATABASE_URL ?? '').trim()
  // The driver's own error quotes the whole address, with its password.
  if (url !== 'memory' && (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url))) throw new Error('DATABASE_URL must be set to a postgres:// address')
  return url
}

async function connect(): Promise<Database> {
  const url = databaseAddress()
  if (url === 'memory') return inMemory()
  const sql = neon(url)
  const inTime = () => ({ fetchOptions: { signal: AbortSignal.timeout(8000) } })
  const query: Query = (text, params) => sql.query(text, params, inTime())
  await query(SCHEMA)
  return {
    query,
    transaction: (statements) =>
      sql.transaction(statements.map(([text, params]) => sql.query(text, params)), { isolationLevel: 'ReadCommitted', ...inTime() }),
  }
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory(): Promise<Database> {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  const query: Query = async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows
  await query(SCHEMA)
  // SEED="Søye 2417:130,Binge 3:82:24,Søye 2388:152::48" gives lambings that started that many minutes ago, then the
  // water bag, which may be empty, and then each lamb. "Søye 2291:300:185:163/117" is finished 117 minutes ago.
  // Nobody ran an action, so the log is empty.
  for (const seed of (process.env.SEED ?? '').split(',').filter(Boolean)) {
    const [lambing, finished] = seed.split('/')
    const [ewe, ...minutes] = lambing.split(':')
    const kinds = minutes.map((_, i) => ['started', 'water_bag'][i] ?? 'lamb')
    if (finished) {
      minutes.push(finished)
      kinds.push('finished')
    }
    await query(
      `with l as (insert into lambing (key, name) values ($1, $2) returning id)
       insert into step (lambing_id, kind, at) select id, kind, at from l, unnest($3::text[], $4::timestamptz[]) s (kind, at)
       where at is not null order by at`,
      [
        randomUUID(),
        ewe,
        kinds,
        minutes.map((ago) => (ago ? new Date(Date.now() - Number(ago) * 60_000).toISOString() : null)),
      ],
    )
  }
  return {
    query,
    transaction: (statements) =>
      local.transaction(async (tx) => {
        const answers: unknown[][] = []
        for (const [sql, params] of statements) answers.push((await tx.query(sql, params)).rows)
        return answers
      }),
  }
}

/** The ongoing lambings, and the finished ones, the last one finished first. */
export async function listAll() {
  const { query } = await database()
  const now = Date.now() // before the list is read, so a later answer is never taken for an older one
  const all = (await query(
    `select l.id, l.key, l.name, json_agg(json_strip_nulls(json_build_object('id', s.id, 'kind', s.kind, 'at', extract(epoch from s.at)::float8 * 1000, 'key', s.key)) order by s.id) as steps
     from lambing l join step s on s.lambing_id = l.id
     group by l.id`,
  )) as (Omit<Lambing, 'steps'> & { steps: LastStep[] })[]
  const isEnded = ({ steps }: (typeof all)[number]) => steps.at(-1)!.kind === 'finished' // nothing can be logged after it
  const ended = all.filter(isEnded).map((one) => ({ ...one, steps: one.steps.slice(0, -1), end: one.steps.at(-1)! }) as Ended)
  return { now, lambings: all.filter((one) => !isEnded(one)) as Lambing[], ended: ended.sort((a, b) => b.end.at - a.end.at) }
}
