import { neon } from '@neondatabase/serverless'
import type { Kind, Mark, Phone } from './api'

/** `patience`: how long the database may take, in ms, when it is not as long as for a mark. */
type Query = (sql: string, params?: unknown[], patience?: number) => Promise<Record<string, any>[]>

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
let ready: Promise<Query> | undefined

/** The connection. Opening it sends no question. */
const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next one tries again
    throw error
  }))

/** The database with its tables, which the first mark or phone sets up. Never a page: it would wake Neon, or ask twice. */
const withTable = () =>
  (ready ??= database().then(async (query) => {
    await query(SCHEMA)
    return query
  }).catch((error) => {
    ready = undefined // the next one tries again
    throw error
  }))

async function connect(): Promise<Query> {
  const url = (process.env.DATABASE_URL ?? '').trim()
  if (url === 'memory') return inMemory()
  // Read as the driver reads it, by the stricter rules for http: addresses.
  if (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url.replace(/^postgres(ql)?:/, 'http:'))) throw new Error('DATABASE_URL must be set to a postgres:// address')
  const sql = neon(url)
  return (text, params, patience = 8_000) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(patience) } })
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory(): Promise<Query> {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  return async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows
}

const COLUMNS = `id, camera, kind, extract(epoch from at)::float8 * 1000 as at, extract(epoch from made_at)::float8 * 1000 as "madeAt"`

/** Why it failed stays in the server's log, without the database's address. */
function logFailure(what: string, error: unknown) {
  // Only the start of the message, and the code: after a colon the driver quotes the address, the host or what the host said, and the causes name the host.
  const { message, sourceError } = error as Error & { sourceError?: { name: string; cause?: { code?: string } } }
  console.error(`${what}:`, message.split(': ')[0], sourceError?.cause?.code ?? sourceError?.name ?? '')
}

/** The first mark makes the table, so without it nothing is marked. */
const hasNoTable = (error: unknown) => (error as { code?: string }).code === '42P01'

/** Shorter than the page's own, so that the log says why it got no answer. */
const LIST_PATIENCE = 4_000

/** Every mark on the camera, the newest moment first. One question to the database. */
export async function listMarks(camera: string): Promise<Mark[]> {
  try {
    const query = await database()
    return (await query(`select ${COLUMNS} from mark where camera = $1 order by mark.at desc, id desc`, [camera], LIST_PATIENCE)) as Mark[]
  } catch (error) {
    if (hasNoTable(error)) return []
    logFailure('The marks are not read', error)
    throw new Error('Not read')
  }
}

/** Stores a mark, or finds the one that is there. `anew` gives that one a new id, so an «Angre» still on its way to the old id finds nothing. */
export async function storeMark(camera: string, kind: Kind, at: number, anew: boolean): Promise<Mark> {
  const [mark] = await change(
    'The mark is not stored',
    withTable(),
    // Without `anew` the update changes nothing: it makes the statement return the mark that is there.
    `insert into mark (camera, kind, at) values ($1, $2, $3) on conflict (camera, kind, at) do update set ${anew ? 'id = default' : 'kind = excluded.kind'}
     returning ${COLUMNS}`,
    [camera, kind, new Date(at).toISOString()],
  )
  return mark as Mark
}

/** Removes one mark. One that is already gone is no error, so it is safe to send twice. */
export async function dropMark(camera: string, id: number) {
  await change('The mark is not removed', database(), 'delete from mark where id = $1 and camera = $2', [id, camera], hasNoTable)
}

/** Stores a phone, or finds the one with that address and gives it the keys it has now. */
export async function storePhone({ endpoint, p256dh, auth }: Phone) {
  const [phone] = await change(
    'The phone is not stored',
    withTable(),
    `insert into phone (endpoint, p256dh, auth) values ($1, $2, $3) on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth
     returning id`,
    [endpoint, p256dh, auth],
  )
  return phone as { id: number }
}

/** `isDone`: says of an error that there was nothing to change. */
async function change(failure: string, connection: Promise<Query>, sql: string, params: unknown[], isDone = (_error: unknown) => false) {
  try {
    const query = await connection
    return await query(sql, params)
  } catch (error) {
    if (isDone(error)) return []
    logFailure(failure, error)
    throw new Error(failure)
  }
}
