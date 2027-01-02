import { PGlite } from '@electric-sql/pglite'
import { expect, test } from '@playwright/test'
import { changeWhoIsIn, listMarks, phonesToTell } from '../src/db.server'

/** The tables as the app before people had names made them, with a mark and a phone in them. */
const BEFORE = `
  create table mark (id int generated always as identity primary key, camera text not null, kind text not null check (kind in ('lamb', 'helped')),
    at timestamptz not null, made_at timestamptz not null default now(), unique (camera, kind, at));
  create table phone (id int generated always as identity primary key, endpoint text not null unique, p256dh text not null, auth text not null, made_at timestamptz not null default now());
  insert into mark (camera, kind, at) values ('cam-1', 'lamb', '2027-04-07T01:12:00Z');
  insert into phone (endpoint, p256dh, auth) values ('https://push.example/1', 'p', 'a');`

test('what is there from before is kept in a database without the new columns, and the app before can still write in it', async () => {
  process.env.DATABASE_URL = 'memory'
  const { query } = PGlite.prototype
  let isOld = false
  PGlite.prototype.query = async function (this: PGlite, ...asked: Parameters<PGlite['query']>) {
    if (!isOld) {
      isOld = true
      await this.exec(BEFORE)
    }
    return query.apply(this, asked)
  } as never
  try {
    const marks = await listMarks('cam-1') // a read meets the old tables first
    expect(marks).toMatchObject([{ id: 1, kind: 'lamb', at: Date.parse('2027-04-07T01:12:00Z') }])
    expect(marks[0]).not.toHaveProperty('by')
    expect(await phonesToTell('gap', Date.now(), null, true), 'a phone from before gets alerts too, while the farm has a code').toMatchObject([{ endpoint: 'https://push.example/1' }])
    // As the app before writes them, without a word about the new columns.
    await changeWhoIsIn('x', ["insert into mark (camera, kind, at) values ('cam-1', 'helped', now()) on conflict (camera, kind, at) do update set kind = excluded.kind returning id"])
    expect(await changeWhoIsIn('x', ["insert into phone (endpoint, p256dh, auth) values ('https://push.example/1', 'q', 'b') on conflict (endpoint) do update set p256dh = excluded.p256dh returning id, access_id"])).toEqual([{ id: 1, access_id: null }])
    expect(await listMarks('cam-1')).toHaveLength(2)
  } finally {
    PGlite.prototype.query = query
  }
})
