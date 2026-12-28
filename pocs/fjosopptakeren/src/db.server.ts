import { neon } from '@neondatabase/serverless'
import { getGlobalStartContext } from '@tanstack/react-start'
import type { Kind, Mark, Phone } from './api'

type Rows = Record<string, any>[]
type Statement = [sql: string, params?: unknown[]]
/** `patience`: how long the database may take, in ms, when it is not as long as for a mark. */
type Query = (sql: string, params?: unknown[], patience?: number) => Promise<Rows>
/** `transaction` saves every statement or none, and gives the rows of each. Each one sees what others saved before it began. */
type Database = { query: Query; transaction: (statements: Statement[]) => Promise<Rows[]> }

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
  -- Who may see the barn (ADR 0010). No token is here, only the SHA-256 hash of each.
  create table if not exists person (
    id int generated always as identity primary key,
    name text not null,
    made_at timestamptz not null default now(),
    removed_at timestamptz, -- empty: is in
    removed_in bigint -- the number of the first list without them
  );
  create table if not exists invitation (
    id int generated always as identity primary key,
    hash text not null unique,
    by_person int references person, -- empty: made on the receiver's machine
    made_at timestamptz not null default now(),
    used_at timestamptz
  );
  create table if not exists access (
    id int generated always as identity primary key,
    person int not null references person,
    hash text not null unique,
    tap text unique, -- the hash of what the device sent with its tap, so that the same tap again finds this one
    made_at timestamptz not null default now()
  );
  create table if not exists knock ( -- a device that waits for a yes
    id text primary key, -- in its QR code. It opens nothing
    hash text not null unique, -- becomes its access with the yes
    number int not null,
    device text not null check (device in ('pc', 'phone', 'home')),
    near text not null, -- a hash of the network address it came from
    made_at timestamptz not null default now(),
    seen_at timestamptz,
    answer text check (answer in ('yes', 'no'))
  );
  -- The list of who is in, as the receiver gets it: its number, and the last one the receiver has said that it has.
  create table if not exists list (id int primary key check (id = 1), number bigint not null, told bigint not null);
  insert into list (id, number, told) values (1, 0, 0) on conflict do nothing;
  -- Columns that came later may be empty, so that the app before them runs on this database too.
  alter table mark add column if not exists person int references person; -- who made it
  alter table phone add column if not exists access int references access; -- the phone it is
  alter table phone add column if not exists told_from timestamptz; -- the start of the gap it was last told about
  alter table phone add column if not exists told_to timestamptz; -- and its end, once it was told that the pictures are back
end $$`

let db: Promise<Database> | undefined
let ready: Promise<Database> | undefined

/** The connection. Opening it sends no question. */
const database = () =>
  (db ??= connect().catch((error) => {
    db = undefined // the next one tries again
    throw error
  }))

/** The database with its tables, which the first change sets up, or the first read that misses something. */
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
  const within = (patience: number) => ({ fetchOptions: { signal: AbortSignal.timeout(patience) } })
  return {
    query: (text, params, patience = 8_000) => sql.query(text, params, within(patience)),
    transaction: (statements) => sql.transaction(statements.map(([text, params]) => sql.query(text, params)), { isolationLevel: 'ReadCommitted', ...within(8_000) }),
  }
}

/** For a developer and the tests: gone when the server stops. */
async function inMemory(): Promise<Database> {
  const name = '@electric-sql/pglite' // not a literal, so the bundler leaves this dev dependency out of the build
  const { PGlite } = (await import(/* @vite-ignore */ name)) as typeof import('@electric-sql/pglite')
  const local = new PGlite()
  return {
    query: async (sql, params) => (await local.query<Record<string, any>>(sql, params)).rows,
    transaction: (statements) =>
      local.transaction(async (tx) => {
        const rows: Rows[] = []
        for (const [sql, params] of statements) rows.push((await tx.query<Record<string, any>>(sql, params)).rows)
        return rows
      }),
  }
}

const COLUMNS = `mark.id, mark.camera, mark.kind, extract(epoch from mark.at)::float8 * 1000 as at, extract(epoch from mark.made_at)::float8 * 1000 as "madeAt",
  (select name from person where person.id = mark.person) as by`

/** A mark from before people had names has no `by`. */
const toMark = ({ by, ...mark }: Rows[number]) => ({ ...mark, ...(by && { by }) }) as Mark & { by?: string }

/** Why it failed stays in the server's log, without the database's address. */
function logFailure(what: string, error: unknown) {
  // Only the start of the message, and the code: after a colon the driver quotes the address, the host or what the host said, and the causes name the host.
  const { message, sourceError } = error as Error & { sourceError?: { name: string; cause?: { code?: string } } }
  console.error(`${what}:`, message.split(': ')[0], sourceError?.cause?.code ?? sourceError?.name ?? '')
}

/** A table or a column is missing: the first change makes them, and a database from an app before this one has only some. */
const lacksSome = (error: unknown) => ['42P01', '42703'].includes((error as { code?: string }).code ?? '')

/** Shorter than the page's own, so that the log says why it got no answer. */
const LIST_PATIENCE = 4_000

/** Asks one question. When a table or a column is missing it sets them up, and asks once more. */
export async function read(failure: string, sql: string, params: unknown[], patience = LIST_PATIENCE): Promise<Rows> {
  try {
    const { query } = await database()
    return await query(sql, params, patience).catch(async (error) => {
      if (!lacksSome(error)) throw error
      return (await withTable()).query(sql, params, patience)
    })
  } catch (error) {
    logFailure(failure, error)
    throw new Error(failure)
  }
}

export async function change(failure: string, sql: string, params: unknown[]): Promise<Rows> {
  try {
    return await (await withTable()).query(sql, params)
  } catch (error) {
    logFailure(failure, error)
    throw new Error(failure)
  }
}

/** Changes who is in, one change at a time in the whole farm, so that a rule about all of them holds. */
export async function changeInTurn(failure: string, sql: string, params: unknown[]): Promise<Rows> {
  try {
    const [, rows] = await (await withTable()).transaction([['select pg_advisory_xact_lock(20)'], [sql, params]])
    return rows
  } catch (error) {
    logFailure(failure, error)
    throw new Error(failure)
  }
}

/** The hash of the access that asks, or null for a phone with the farm's code. */
function askingAccess(): string | null {
  const who = getGlobalStartContext()?.who
  return who?.is === 'person' ? who.hash : null
}

/** Every mark on the camera, the newest moment first. One question to the database. */
export const listMarks = async (camera: string): Promise<Mark[]> =>
  (await read('The marks are not read', `select ${COLUMNS} from mark where camera = $1 order by mark.at desc, id desc`, [camera])).map(toMark)

/** Stores a mark, or finds the one that is there, which keeps the one who made it. */
export async function storeMark(camera: string, kind: Kind, at: number): Promise<Mark> {
  const [mark] = await change(
    'The mark is not stored',
    // The update changes nothing: it makes the statement return the mark that is there.
    `insert into mark (camera, kind, at, person) values ($1, $2, $3, (select person from access where hash = $4))
     on conflict (camera, kind, at) do update set kind = excluded.kind returning ${COLUMNS}`,
    [camera, kind, new Date(at).toISOString(), askingAccess()],
  )
  return toMark(mark)
}

/** Removes one mark. One that is already gone is no error, so it is safe to send twice. */
export async function dropMark(camera: string, id: number) {
  await change('The mark is not removed', 'delete from mark where id = $1 and camera = $2', [id, camera])
}

/** Stores a phone, or finds the one with that address and gives it the keys and the access it has now. */
export async function storePhone({ endpoint, p256dh, auth }: Phone) {
  const [phone] = await change(
    'The phone is not stored',
    `insert into phone (endpoint, p256dh, auth, access) values ($1, $2, $3, (select id from access where hash = $4))
     on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, access = excluded.access returning id`,
    [endpoint, p256dh, auth, askingAccess()],
  )
  return phone as { id: number }
}
