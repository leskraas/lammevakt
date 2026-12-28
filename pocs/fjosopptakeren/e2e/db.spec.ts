import { PGlite } from '@electric-sql/pglite'
import { expect, test } from '@playwright/test'
import { change, listMarks } from '../src/db.server'

/** The tables as the app before people had names made them, with a mark and a phone in them. */
const BEFORE = `
  create table mark (id int generated always as identity primary key, camera text not null, kind text not null check (kind in ('lamb', 'helped')),
    at timestamptz not null, made_at timestamptz not null default now(), unique (camera, kind, at));
  create table phone (id int generated always as identity primary key, endpoint text not null unique, p256dh text not null, auth text not null, made_at timestamptz not null default now());
  insert into mark (camera, kind, at) values ('cam-1', 'lamb', '2027-04-07T01:12:00Z');
  insert into phone (endpoint, p256dh, auth) values ('https://push.example/1', 'p', 'a');`

test('every mark from before is there in a database without the new columns, and the app before runs on the tables of this one', async () => {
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
    const marks = await listMarks('cam-1')
    expect(marks).toMatchObject([{ id: 1, kind: 'lamb', at: Date.parse('2027-04-07T01:12:00Z') }])
    expect(marks[0]).not.toHaveProperty('by')
    // As the app before writes them, without a word about the new columns.
    await change('x', "insert into mark (camera, kind, at) values ($1, 'helped', now()) on conflict (camera, kind, at) do update set kind = excluded.kind returning id", ['cam-1'])
    expect(await change('x', "insert into phone (endpoint, p256dh, auth) values ($1, 'q', 'b') on conflict (endpoint) do update set p256dh = excluded.p256dh returning id, access", ['https://push.example/1'])).toEqual([{ id: 1, access: null }])
    expect(await listMarks('cam-1')).toHaveLength(2)
  } finally {
    PGlite.prototype.query = query
  }
})

test('an invitation works for a day, a lost answer for 10 minutes and a device that waits for 10', async () => {
  Object.assign(process.env, { DATABASE_URL: 'memory', RECEIVER_URL: 'http://127.0.0.1:1', RECEIVER_KEY: 'made-up-key' }) // nothing answers there
  const { answerKnock, hashOf, invitedBy, join, knockOf, newInvitation, newToken } = await import('../src/access.server')
  const age = (table: string, by: string) => change('x', `update ${table} set made_at = made_at - $1::interval`, [by])

  const [late, invitation, tap] = [await newInvitation(), await newInvitation(), newToken()]
  await age('invitation', '23 hours 59 minutes')
  expect(await invitedBy(late)).toBeNull() // from the owner
  const ola = (await join('Ola', tap, { invitation }))!
  await age('invitation', '2 minutes')
  expect(await invitedBy(late)).toBeUndefined()
  expect(await join('Per', newToken(), { invitation: late })).toBeNull()

  await age('access', '9 minutes')
  const again = (await join('Ola', tap, { invitation }))!
  expect(again).not.toBe(ola)
  await age('access', '2 minutes')
  expect(await join('Ola', tap, { invitation })).toBeNull()

  const pc = newToken()
  await change('x', "insert into knock (id, hash, number, device, near) values ('pc', $1, 42, 'pc', '')", [hashOf(pc)])
  await age('knock', '11 minutes')
  expect(await knockOf(pc)).toMatchObject({ state: 'gone' })
  expect(await answerKnock('pc', true, hashOf(again))).toBe(false)
  // No token is anywhere in the database, only hashes.
  const all = JSON.stringify(await change('x', 'select (select json_agg(i) from invitation i) as i, (select json_agg(a) from access a) as a, (select json_agg(k) from knock k) as k', []))
  for (const secret of [late, invitation, tap, ola, again, pc]) expect(all).not.toContain(secret)
})
