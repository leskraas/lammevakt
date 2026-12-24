import { neon } from '@neondatabase/serverless'
import type { Kind, Mark, Phone } from './api'

type Query = (sql: string, params?: unknown[]) => Promise<Record<string, any>[]>

// One statement behind a lock, so two servers starting at once can't collide.
// A database that has a table keeps it as it is: a later change needs its own `alter`.
const SCHEMA = `do $$ begin
  perform pg_advisory_xact_lock(19);
  create table if not exists mark (
    id int generated always as identity primary key,
    camera text not null,
    kind text not null check (kind in ('lamb', 'helped')),
    at timestamptz not null, -- the moment it is about
    made_at timestamptz not null default now(),
    unique (camera, kind, at) -- so a mark that is sent twice is one mark
  );
  create table if not exists phone (
    id int generated always as identity primary key,
    endpoint text not null unique, -- the address its push service gave it
    p256dh text not null,
    auth text not null,
    made_at timestamptz not null default now()
  );
end $$`

let db: Promise<Query> | undefined

/** Set up at the first mark or phone, never by a page, so that Neon can sleep. */
const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next one tries again
    throw error
  }))

async function connect(): Promise<Query> {
  const url = (process.env.DATABASE_URL ?? '').trim()
  if (url === 'memory') return inMemory()
  // Read as the driver reads it, by the stricter rules for http: addresses.
  if (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url.replace(/^postgres(ql)?:/, 'http:'))) throw new Error('DATABASE_URL must be set to a postgres:// address')
  const sql = neon(url)
  const query: Query = (text, params) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(8_000) } })
  await query(SCHEMA)
  return query
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory(): Promise<Query> {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  await local.exec(SCHEMA)
  return async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows
}

/** Stores a mark, or finds the one that is there. `anew` gives that one a new id, so an «Angre» still on its way to the old id finds nothing. */
export async function storeMark(camera: string, kind: Kind, at: number, anew: boolean): Promise<Mark> {
  const [mark] = await ask(
    'The mark is not stored',
    // Without `anew` the update changes nothing: it makes the statement return the mark that is there.
    `insert into mark (camera, kind, at) values ($1, $2, $3) on conflict (camera, kind, at) do update set ${anew ? 'id = default' : 'kind = excluded.kind'}
     returning id, camera, kind, extract(epoch from at)::float8 * 1000 as at, extract(epoch from made_at)::float8 * 1000 as "madeAt"`,
    [camera, kind, new Date(at).toISOString()],
  )
  return mark as Mark
}

/** Removes one mark. One that is already gone is no error, so it is safe to send twice. */
export async function dropMark(camera: string, id: number) {
  await ask('The mark is not removed', 'delete from mark where id = $1 and camera = $2', [id, camera])
}

/** Stores a phone, or finds the one with that address and gives it the keys it has now. */
export async function storePhone({ endpoint, p256dh, auth }: Phone) {
  const [phone] = await ask(
    'The phone is not stored',
    `insert into phone (endpoint, p256dh, auth) values ($1, $2, $3) on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth
     returning id`,
    [endpoint, p256dh, auth],
  )
  return phone as { id: number }
}

/** Why it failed stays in the server's log, after `failure` and without the database's address. */
async function ask(failure: string, sql: string, params: unknown[]) {
  try {
    const query = await database()
    return await query(sql, params)
  } catch (error) {
    // Only the start of the message, and the code: after a colon the driver quotes the address, the host or what the host said, and the causes name the host.
    const { message, sourceError } = error as Error & { sourceError?: { name: string; cause?: { code?: string } } }
    console.error(`${failure}:`, message.split(': ')[0], sourceError?.cause?.code ?? sourceError?.name ?? '')
    throw new Error(failure)
  }
}
