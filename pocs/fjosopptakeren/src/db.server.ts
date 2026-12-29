import { neon } from '@neondatabase/serverless'
import type { Kind, Mark, Phone } from './api'

/** `patience`: how long the database may take, in ms, when it is not as long as for a mark. */
type Query = (sql: string, params?: unknown[], patience?: number) => Promise<Record<string, any>[]>
export type Statement = [sql: string, params?: unknown[]]
/** `transaction` saves every statement or none, and gives the rows of the last. Each one sees what others saved before it began. */
type Database = { query: Query; transaction: (statements: Statement[]) => Promise<Record<string, any>[]> }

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
  create table if not exists person (
    id int generated always as identity primary key,
    name text not null,
    joined_at timestamptz not null default now(),
    removed_at timestamptz, -- no access of theirs opens anything, until «Angre»
    removed_in bigint -- the number of the list that first left them out
  );
  create table if not exists access ( -- one phone, Home Screen app or PC
    id int generated always as identity primary key,
    person_id int not null references person,
    hash text not null unique, -- SHA-256 of the token in its cookie, which is stored nowhere
    made_at timestamptz not null default now(),
    made_with text unique -- the hash of what the phone sent with its tap, so that the tap sent again is the same access
  );
  create table if not exists invitation (
    id int generated always as identity primary key,
    hash text not null unique,
    from_person int references person, -- null: made on the receiver's machine
    made_at timestamptz not null default now(),
    used_at timestamptz
  );
  create table if not exists knock ( -- a device that waits for a yes, for 10 minutes
    id text primary key, -- in the address its QR code opens
    hash text not null unique, -- of the token it has already, which opens nothing until the yes
    kind text not null check (kind in ('phone', 'pc', 'home')),
    number int not null,
    net text not null, -- the network it came from
    made_at timestamptz not null default now(),
    seen_at timestamptz, -- a phone that is in has the question on its screen
    answer boolean
  );
  create table if not exists access_list ( -- one row: the number of the list of who is in, and the last one the receiver has
    farm boolean primary key default true check (farm),
    number bigint not null default 0,
    told bigint not null default 0
  );
  insert into access_list default values on conflict do nothing;
  alter table mark add column if not exists person_id int references person; -- null: from before, or a phone with the farm's code
  alter table phone add column if not exists access_id int references access;
  alter table phone add column if not exists told_gap timestamptz; -- when the gap began that it was last told about
  alter table phone add column if not exists told_end timestamptz; -- when that gap ended, once it has been told that too
end $$`

let db: Promise<Database> | undefined
let ready: Promise<Database> | undefined

/** The connection. Opening it sends no question. */
const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next one tries again
    throw error
  }))

/** The database with its tables, which the first change sets up, or the first read that misses one. */
const withTable = () =>
  (ready ??= database().then(async (opened) => {
    await opened.query(SCHEMA)
    return opened
  }).catch((error) => {
    ready = undefined // the next one tries again
    throw error
  }))

async function connect(): Promise<Database> {
  const url = (process.env.DATABASE_URL ?? '').trim()
  if (url === 'memory') return inMemory()
  // Read as the driver reads it, by the stricter rules for http: addresses.
  if (!/^postgres(ql)?:\/\//.test(url) || !URL.canParse(url.replace(/^postgres(ql)?:/, 'http:'))) throw new Error('DATABASE_URL must be set to a postgres:// address')
  const sql = neon(url)
  const within = (patience = 8_000) => ({ fetchOptions: { signal: AbortSignal.timeout(patience) } })
  return {
    query: (text, params, patience) => sql.query(text, params, within(patience)),
    transaction: async (statements) => (await sql.transaction(statements.map(([text, params]) => sql.query(text, params)), { isolationLevel: 'ReadCommitted', ...within() })).at(-1)!,
  }
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory(): Promise<Database> {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  return {
    query: async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows,
    transaction: (statements) => local.transaction(async (tx) => {
      let rows: Record<string, any>[] = []
      for (const [sql, params] of statements) rows = (await tx.query<Record<string, any>>(sql, params)).rows
      return rows
    }),
  }
}

const COLUMNS = `mark.id, camera, kind, extract(epoch from at)::float8 * 1000 as at, extract(epoch from made_at)::float8 * 1000 as "madeAt"`

/** Why it failed stays in the server's log, without the database's address. */
function logFailure(what: string, error: unknown) {
  // Only the start of the message, and the code: after a colon the driver quotes the address, the host or what the host said, and the causes name the host.
  const { message, sourceError } = error as Error & { sourceError?: { name: string; cause?: { code?: string } } }
  console.error(`${what}:`, message.split(': ')[0], sourceError?.cause?.code ?? sourceError?.name ?? '')
}

/** A table or a column is missing: the database is new, or from before the app it now has. */
const isBehind = (error: unknown) => ['42P01', '42703'].includes((error as { code?: string }).code ?? '')

/** Shorter than the page's own, so that the log says why it got no answer. */
const LIST_PATIENCE = 4_000

/** Every mark on the camera, the newest moment first. One question to the database. */
export async function listMarks(camera: string): Promise<Mark[]> {
  const marks = await read('The marks are not read', `select ${COLUMNS}, name as by from mark left join person on person.id = person_id where camera = $1 order by mark.at desc, mark.id desc`, [camera], LIST_PATIENCE)
  return marks.map(({ by, ...mark }) => (by === null ? mark : { ...mark, by })) as Mark[]
}

/** Asks for what is there. A database without the tables gets them, and is asked once more. */
export async function read(failure: string, sql: string, params: unknown[], patience?: number) {
  try {
    const { query } = await database()
    return await query(sql, params, patience).catch(async (error) => {
      if (!isBehind(error)) throw error
      await withTable()
      return query(sql, params, patience)
    })
  } catch (error) {
    logFailure(failure, error)
    throw new Error(failure)
  }
}

/** Stores a mark, or finds the one that is there. `access`: the phone that made it, unless it only has the farm's code. */
export async function storeMark(camera: string, kind: Kind, at: number, access?: number): Promise<Mark> {
  const [mark] = await change(
    'The mark is not stored',
    withTable(),
    // The update changes nothing: it makes the statement return the mark that is there.
    `insert into mark (camera, kind, at, person_id) values ($1, $2, $3, (select person_id from access where id = $4)) on conflict (camera, kind, at) do update set kind = excluded.kind
     returning ${COLUMNS}`,
    [camera, kind, new Date(at).toISOString(), access ?? null],
  )
  return mark as Mark
}

/** Removes one mark. One that is already gone is no error, so it is safe to send twice. */
export async function dropMark(camera: string, id: number) {
  await change('The mark is not removed', database(), 'delete from mark where id = $1 and camera = $2', [id, camera], isBehind)
}

/** Stores a phone, or finds the one with that address and gives it the keys it has now. */
export async function storePhone({ endpoint, p256dh, auth }: Phone, access?: number) {
  const [phone] = await change(
    'The phone is not stored',
    withTable(),
    `insert into phone (endpoint, p256dh, auth, access_id) values ($1, $2, $3, $4)
     on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, access_id = excluded.access_id
     returning id`,
    [endpoint, p256dh, auth, access ?? null],
  )
  return phone as { id: number }
}

type Reachable = Phone & { id: number }

/** The phone with this address, when the one who asks has it. `access` is missing for a phone with only the farm's code. */
export async function findPhone(endpoint: string, access?: number) {
  const [phone] = await read('The phone is not read', 'select id, endpoint, p256dh, auth from phone where endpoint = $1 and access_id is not distinct from $2', [endpoint, access ?? null], LIST_PATIENCE)
  return phone as Reachable | undefined
}

/** The phones that have not been told of this gap, or of its end when it has one. None whose person is removed, so «Angre» gives them back. One without a person only when `farm`: a phone with the farm's code is let in. */
export const phonesToTell = (from: number, to: number | null, farm: boolean) =>
  read(
    'The phones are not read',
    `select phone.id, endpoint, p256dh, auth from phone left join access on access.id = access_id left join person on person.id = person_id
     where removed_at is null and (access_id is not null or $3::boolean) and (told_gap is distinct from $1::timestamptz or ($2::timestamptz is not null and told_end is distinct from $2::timestamptz))`,
    [new Date(from).toISOString(), to && new Date(to).toISOString(), farm],
    LIST_PATIENCE,
  ) as Promise<Reachable[]>

export const markTold = (ids: number[], from: number, to: number | null) =>
  change('Who was told is not stored', database(), 'update phone set told_gap = $2, told_end = $3 where id = any($1::int[])', [ids, new Date(from).toISOString(), to && new Date(to).toISOString()])

export const forgetPhones = (endpoints: string[]) => change('The phone is not forgotten', database(), 'delete from phone where endpoint = any($1::text[])', [endpoints], isBehind)

/** `isDone`: says of an error that there was nothing to change. */
async function change(failure: string, connection: Promise<Database>, sql: string, params: unknown[], isDone = (_error: unknown) => false) {
  try {
    const { query } = await connection
    return await query(sql, params)
  } catch (error) {
    if (isDone(error)) return []
    logFailure(failure, error)
    throw new Error(failure)
  }
}

/** One change to who is in at a time, so a rule about several rows holds. Gives the rows of the last statement. */
export async function changeWhoIsIn(failure: string, ...statements: Statement[]) {
  try {
    return await (await withTable()).transaction([['select pg_advisory_xact_lock(20)'], ...statements])
  } catch (error) {
    logFailure(failure, error)
    throw new Error(failure)
  }
}
