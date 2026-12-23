import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { runAction } from '../src/actions.server'
import { database, ongoing } from '../src/db.server'
import { NAME_LENGTH } from '../src/name'

// The rules that hold whoever acts, on the server's own code with a database in memory: no page.

process.env.DATABASE_URL = 'memory'
process.env.SEED = ''

const log = async () => (await database()).query('select action, actor, lambing_id, at from action_log order by id')
const names = async () => (await ongoing()).lambings.map((lambing) => lambing.name)

/** A new lambing, and what the log says from here on. */
async function begin(name: string) {
  const key = randomUUID()
  await runAction('start', 'farm', { key, name })
  const { id } = (await ongoing()).lambings.find((lambing) => lambing.key === key)!
  const before = (await log()).length
  return { key, id, logged: async () => (await log()).slice(before) }
}

test('a start and a «Ferdig» each leave one log row: action, actor, lambing and time', async () => {
  const from = Date.now()
  const before = (await log()).length
  const { id } = await begin('Søye 1')
  await runAction('finish', 'farm', id)
  const rows = (await log()).slice(before)
  expect(rows).toEqual([
    { action: 'start', actor: 'farm', lambing_id: id, at: expect.any(Date) },
    { action: 'finish', actor: 'farm', lambing_id: id, at: expect.any(Date) },
  ])
  for (const { at } of rows) {
    expect(at.getTime()).toBeGreaterThanOrEqual(from)
    expect(at.getTime()).toBeLessThanOrEqual(Date.now())
  }
  expect(await names()).not.toContain('Søye 1')
})

test('the same start or «Ferdig» sent twice is one change and one log row', async () => {
  const { key, id, logged } = await begin('Søye 2')
  await runAction('start', 'farm', { key, name: 'Søye 2' })
  expect(await logged()).toEqual([])
  expect((await names()).filter((name) => name === 'Søye 2')).toHaveLength(1)
  await runAction('finish', 'farm', id)
  await runAction('finish', 'farm', id)
  expect(await logged()).toHaveLength(1)
})

test('when the log row cannot be written, the lambing is as it was', async () => {
  const { id, logged } = await begin('Søye 3')
  const { query } = await database()
  await query('alter table action_log add constraint broken check (false) not valid') // for new rows only
  try {
    await expect(runAction('finish', 'farm', id)).rejects.toThrow(/broken/)
    await expect(runAction('start', 'farm', { key: randomUUID(), name: 'Søye 4' })).rejects.toThrow(/broken/)
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await names()).toContain('Søye 3')
  expect(await names()).not.toContain('Søye 4')
  expect(await logged()).toEqual([])
})

test('an actor the action does not allow is refused: nothing changes and nothing is logged', async () => {
  const { id, logged } = await begin('Søye 5')
  await expect(runAction('finish', 'camera', id)).rejects.toThrow('camera may not run finish')
  await expect(runAction('start', 'camera', { key: randomUUID(), name: 'Søye 6' })).rejects.toThrow('camera may not run start')
  expect(await names()).toContain('Søye 5')
  expect(await names()).not.toContain('Søye 6')
  expect(await logged()).toEqual([])
})

test('input an action does not take is refused: nothing changes and nothing is logged', async () => {
  const { id, logged } = await begin('Søye 7')
  const tooLong = 'x'.repeat(NAME_LENGTH + 1)
  await expect(runAction('start', 'farm', { key: randomUUID(), name: tooLong })).rejects.toThrow('Expected a name')
  await expect(runAction('start', 'farm', { key: 'short', name: 'Søye 8' })).rejects.toThrow('Expected a UUID')
  await expect(runAction('finish', 'farm', id + 0.5)).rejects.toThrow('Expected a lambing id')
  expect(await names()).toContain('Søye 7')
  expect(await names()).not.toContain(tooLong)
  expect(await names()).not.toContain('Søye 8')
  expect(await logged()).toEqual([])
})
