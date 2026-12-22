import { randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'

type Query = (sql: string, params?: unknown[]) => Promise<Record<string, any>[]>
export type Lambing = { id: number; key: string; name: string; startedAt: number }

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
end $$`

let db: Promise<Query> | undefined

const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next request tries again
    throw error
  }))

async function connect() {
  const url = (process.env.DATABASE_URL ?? '').trim()
  if (url === 'memory') return inMemory()
  // The driver's own error quotes the whole address, with its password.
  if (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url)) throw new Error('DATABASE_URL must be set to a postgres:// address')
  const sql = neon(url)
  const run: Query = (text, params) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(8000) } })
  await run(SCHEMA)
  return run
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory() {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  const run: Query = async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows
  await run(SCHEMA)
  // SEED="Søye 2417:130,Binge 3:82" starts lambings that many minutes ago.
  for (const [ewe, minutes] of (process.env.SEED ?? '').split(',').filter(Boolean).map((s) => s.split(':')))
    await insert(run, randomUUID(), ewe, Date.now() - Number(minutes) * 60_000)
  return run
}

const insert = (run: Query, key: string, name: string, at: number) =>
  run(
    `with l as (insert into lambing (key, name) values ($1, $2) on conflict (key) do nothing returning id)
     insert into step (lambing_id, kind, at) select id, 'started', $3::timestamptz from l`,
    [key, name, new Date(at).toISOString()],
  )

export async function ongoing() {
  const query = await database()
  const now = Date.now() // before the list is read, so a later answer is never taken for an older one
  const lambings = (await query(
    `select l.id, l.key, l.name, extract(epoch from s.at)::float8 * 1000 as "startedAt"
     from lambing l join step s on s.lambing_id = l.id and s.kind = 'started'
     where not exists (select 1 from step f where f.lambing_id = l.id and f.kind = 'finished')`,
  )) as Lambing[]
  return { now, lambings }
}

/** Safe to repeat: the same key is the same lambing. */
export const startLambing = async (key: string, name: string) => void (await insert(await database(), key, name, Date.now()))

/** The time it was finished: the first one, when both phones finish it. */
export async function finishLambing(id: number): Promise<number> {
  const query = await database()
  await query(`insert into step (lambing_id, kind, at) values ($1, 'finished', $2::timestamptz) on conflict do nothing`, [
    id,
    new Date().toISOString(),
  ])
  const sql = `select extract(epoch from at)::float8 * 1000 as at from step where lambing_id = $1 and kind = 'finished'`
  return (await query(sql, [id]))[0].at
}
