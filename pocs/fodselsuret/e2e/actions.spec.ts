import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { type Input, type LastStep, Refused, runAction } from '../src/actions.server'
import { database, ongoing } from '../src/db.server'
import { NAME_LENGTH } from '../src/name'

// The rules that hold whoever acts, on the server's own code with a database in memory: no page.

process.env.DATABASE_URL = 'memory'
process.env.SEED = ''

const log = async () => (await database()).query('select action, actor, lambing_id, at from action_log order by id')
const steps = async (id: number) => (await ongoing()).lambings.find((lambing) => lambing.id === id)?.steps.map(({ id: _, ...step }) => step)
const lastId = async (id: number) => (await ongoing()).lambings.find((lambing) => lambing.id === id)!.steps.at(-1)!.id
const names = async () => (await ongoing()).lambings.map((lambing) => lambing.name)

/** A new lambing, and what the log says from here on. */
async function begin(name: string) {
  const key = randomUUID()
  await runAction('start', 'farm', { key, name, at: Date.now() })
  const { id } = (await ongoing()).lambings.find((lambing) => lambing.key === key)!
  const before = (await log()).length
  return { key, id, logged: async () => (await log()).slice(before) }
}

test('a start and a «Ferdig» each leave one log row: action, actor, lambing and time', async () => {
  const from = Date.now()
  const before = (await log()).length
  const { id } = await begin('Søye 1')
  await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })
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
  await runAction('start', 'farm', { key, name: 'Søye 2', at: Date.now() })
  expect(await logged()).toEqual([])
  expect((await names()).filter((name) => name === 'Søye 2')).toHaveLength(1)
  await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })
  await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })
  expect(await logged()).toHaveLength(1)
})

test('when the log row cannot be written, the lambing is as it was', async () => {
  const { id, logged } = await begin('Søye 3')
  const { query } = await database()
  await query('alter table action_log add constraint broken check (false) not valid') // for new rows only
  try {
    await expect(runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })).rejects.toThrow(/broken/)
    await expect(runAction('start', 'farm', { key: randomUUID(), name: 'Søye 4', at: Date.now() })).rejects.toThrow(/broken/)
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await names()).toContain('Søye 3')
  expect(await names()).not.toContain('Søye 4')
  expect(await logged()).toEqual([])
})

test('an actor the action does not allow is refused: nothing changes and nothing is logged', async () => {
  const { id, logged } = await begin('Søye 5')
  await expect(runAction('finish', 'camera', { id, key: randomUUID(), at: Date.now() })).rejects.toThrow('camera may not run finish')
  await expect(runAction('start', 'camera', { key: randomUUID(), name: 'Søye 6', at: Date.now() })).rejects.toThrow('camera may not run start')
  expect(await names()).toContain('Søye 5')
  expect(await names()).not.toContain('Søye 6')
  expect(await logged()).toEqual([])
})

test('input an action does not take is refused: nothing changes and nothing is logged', async () => {
  const { id, logged } = await begin('Søye 7')
  const tooLong = 'x'.repeat(NAME_LENGTH + 1)
  await expect(runAction('start', 'farm', { key: randomUUID(), name: tooLong, at: Date.now() })).rejects.toThrow('Expected a name')
  await expect(runAction('start', 'farm', { key: 'short', name: 'Søye 8', at: Date.now() })).rejects.toThrow('Expected a UUID')
  await expect(runAction('start', 'farm', { key: randomUUID(), name: 'Søye 8', at: NaN })).rejects.toThrow('Expected a time')
  await expect(runAction('finish', 'farm', { id: id + 0.5, key: randomUUID(), at: Date.now() })).rejects.toThrow('Expected a lambing id')
  await expect(runAction('finish', 'farm', { id, key: randomUUID(), at: NaN })).rejects.toThrow('Expected a time')
  expect(await names()).toContain('Søye 7')
  expect(await names()).not.toContain(tooLong)
  expect(await names()).not.toContain('Søye 8')
  expect(await logged()).toEqual([])
})

test('a «Vannblære» is one step with the time of the tap, and one log row, however often it is sent', async () => {
  const { id, logged } = await begin('Søye 9')
  const tap = { id, key: randomUUID(), at: Date.now() }
  const from = Date.now()
  await runAction('water_bag', 'farm', tap)
  await runAction('water_bag', 'farm', tap)
  expect(await steps(id)).toEqual([{ kind: 'started', at: expect.any(Number) }, { kind: 'water_bag', at: tap.at, key: tap.key }])
  const rows = await logged()
  expect(rows).toEqual([{ action: 'water_bag', actor: 'farm', lambing_id: id, at: expect.any(Date) }])
  expect(rows[0].at.getTime()).toBeGreaterThanOrEqual(from)

  await expect(runAction('water_bag', 'farm', { ...tap, key: randomUUID() }), 'another tap').rejects.toThrow(`water_bag was refused for lambing ${id}`)
  await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })
  await runAction('water_bag', 'farm', tap) // the answer was lost, and the other phone was quicker with «Ferdig»
  expect(await logged()).toHaveLength(2)
})

test('a «Vannblære» that breaks a rule is refused: nothing changes and nothing is logged', async () => {
  const { id, logged } = await begin('Søye 10')
  const { query } = await database()
  await query(`update step set at = '2026-04-06T01:02:40Z' where lambing_id = $1`, [id])
  const before = await steps(id)
  const tap = { id, key: randomUUID(), at: Date.now() }
  const minute = 60_000
  const refused = async (change: Partial<Input<'water_bag'>>, why = 'water_bag was refused') =>
    expect(runAction('water_bag', 'farm', { ...tap, ...change }), JSON.stringify(change)).rejects.toThrow(why)

  await expect(runAction('water_bag', 'camera', tap)).rejects.toThrow('camera may not run water_bag')
  await refused({ at: Date.now() + minute })
  await refused({ at: Date.parse('2026-04-06T01:01:59Z') })
  await refused({ id: 9999 })
  await refused({ id: 0.5 }, 'Expected a lambing id')
  await refused({ key: 'short' }, 'Expected a UUID')
  await refused({ at: NaN }, 'Expected a time')
  await query('alter table action_log add constraint broken check (false) not valid')
  try {
    await refused({}, 'broken')
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await steps(id)).toEqual(before)
  expect(await logged()).toEqual([])

  const sameMinute = Date.parse('2026-04-06T01:02:05Z') // before the start by the second, not by the minute
  await runAction('water_bag', 'farm', { ...tap, at: sameMinute })
  expect((await steps(id))?.at(-1)).toEqual({ kind: 'water_bag', at: sameMinute, key: tap.key })
})

test('a finished lambing takes no «Vannblære»', async () => {
  const { id, logged } = await begin('Søye 11')
  await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() })
  await expect(runAction('water_bag', 'farm', { id, key: randomUUID(), at: Date.now() })).rejects.toThrow('water_bag was refused')
  expect(await logged()).toHaveLength(1)
})

test('a start and a «Ferdig» are saved with the time of the tap, which is never in the future', async () => {
  const minute = 60_000
  const key = randomUUID()
  const at = Date.now() - 10 * minute
  await runAction('start', 'farm', { key, name: 'Søye 12', at })
  const lambing = (await ongoing()).lambings.find((one) => one.key === key)!
  expect(await steps(lambing.id)).toEqual([{ kind: 'started', at }])
  const logged = (await log()).length

  await expect(runAction('start', 'farm', { key: randomUUID(), name: 'Søye 13', at: Date.now() + minute })).rejects.toThrow('start was refused')
  await expect(runAction('finish', 'farm', { id: lambing.id, key: randomUUID(), at: Date.now() + minute })).rejects.toThrow(`finish was refused for lambing ${lambing.id}`)
  await expect(runAction('finish', 'farm', { id: lambing.id, key: randomUUID(), at: at - minute }), 'before the start').rejects.toThrow('finish was refused')
  expect(await names()).toContain('Søye 12')
  expect(await names()).not.toContain('Søye 13')
  expect(await log()).toHaveLength(logged)

  await runAction('finish', 'farm', { id: lambing.id, key: randomUUID(), at: at + minute })
  expect(await runAction('finish', 'farm', { id: lambing.id, key: randomUUID(), at: at + 2 * minute }), 'the first one counts').toMatchObject({ kind: 'finished', at: at + minute })
})

test('a refused step says which step came last, and changes nothing', async () => {
  const minute = 60_000
  const at = Math.floor(Date.now() / minute) * minute - 10 * minute
  const key = randomUUID()
  await runAction('start', 'farm', { key, name: 'Søye 14', at })
  const { id } = (await ongoing()).lambings.find((one) => one.key === key)!
  const tap = (minutes: number) => ({ id, key: randomUUID(), at: at + minutes * minute })
  const refused = async (name: 'water_bag' | 'finish', minutes: number, last?: Omit<LastStep, 'id'>) => {
    const error = await runAction(name, 'farm', tap(minutes)).catch((error) => error)
    expect(error, `${name} at ${minutes} min`).toBeInstanceOf(Refused)
    last ? expect(error.last).toMatchObject(last) : expect(error.last).toBeUndefined()
  }

  await runAction('water_bag', 'farm', tap(5.5))
  const before = await steps(id)
  const rows = (await log()).length
  await refused('finish', 4, { kind: 'water_bag', at: at + 5.5 * minute })
  await refused('finish', 12) // in the future: it can be saved later
  expect(await steps(id)).toEqual(before)
  expect(await log()).toHaveLength(rows)

  await runAction('finish', 'farm', tap(5)) // the same minute as the last step
  await refused('water_bag', 6, { kind: 'finished', at: at + 5 * minute })
  await refused('water_bag', 12, { kind: 'finished', at: at + 5 * minute })
  expect(await runAction('finish', 'farm', tap(4)), 'no refusal: it is finished, with the first time').toMatchObject({ kind: 'finished', at: at + 5 * minute })
  expect(await log()).toHaveLength(rows + 1)
})

test('each «Lam født» is one more step, with one log row, however often it is sent', async () => {
  const { id, logged } = await begin('Søye 15')
  const first = { id, key: randomUUID(), at: Date.now() }
  const twin = { id, key: randomUUID(), at: Date.now() }
  const from = Date.now()
  for (const tap of [first, twin, first]) await runAction('lamb', 'farm', tap)
  expect((await steps(id))?.slice(1)).toEqual([first, twin].map(({ key, at }) => ({ kind: 'lamb', key, at })))
  const row = { action: 'lamb', actor: 'farm', lambing_id: id, at: expect.any(Date) }
  const rows = await logged()
  expect(rows).toEqual([row, row])
  expect(rows[0].at.getTime()).toBeGreaterThanOrEqual(from)
})

test('a «Lam født» without its log row, or by an actor it does not allow, changes nothing', async () => {
  const { id, logged } = await begin('Søye 16')
  const tap = { id, key: randomUUID(), at: Date.now() }
  await expect(runAction('lamb', 'camera', tap)).rejects.toThrow('camera may not run lamb')
  const { query } = await database()
  await query('alter table action_log add constraint broken check (false) not valid')
  try {
    await expect(runAction('lamb', 'farm', tap)).rejects.toThrow(/broken/)
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await steps(id)).toHaveLength(1)
  expect(await logged()).toEqual([])
})

test('after a lamb no «Vannblære» is saved, whatever its time, and no step from before the lamb', async () => {
  const minute = 60_000
  const at = Date.now() - 10 * minute
  const key = randomUUID()
  await runAction('start', 'farm', { key, name: 'Søye 17', at })
  const { id } = (await ongoing()).lambings.find((one) => one.key === key)!
  const tap = (minutes: number) => ({ id, key: randomUUID(), at: at + minutes * minute })
  await runAction('lamb', 'farm', tap(5))
  const before = await steps(id)
  const rows = (await log()).length
  for (const [name, minutes] of [['water_bag', 4], ['water_bag', 5], ['water_bag', 6], ['water_bag', 12], ['lamb', 4], ['finish', 4]] as const) {
    const error = await runAction(name, 'farm', tap(minutes)).catch((error) => error)
    expect(error, `${name} at ${minutes} min`).toBeInstanceOf(Refused)
    expect(error.last).toMatchObject({ kind: 'lamb', at: at + 5 * minute })
  }
  expect(await steps(id)).toEqual(before)

  await runAction('finish', 'farm', tap(7))
  await expect(runAction('lamb', 'farm', tap(8))).rejects.toMatchObject({ last: { kind: 'finished', at: at + 7 * minute } })
  expect(await log()).toHaveLength(rows + 1)
})

test('an undo takes back the last step with one log row, however often it is sent, and the rows from before stay', async () => {
  const { id, logged } = await begin('Søye 18')
  const waterBag = { id, key: randomUUID(), at: Date.now() }
  await runAction('water_bag', 'farm', waterBag)
  const before = await steps(id)
  const lamb = { id, key: randomUUID(), at: Date.now() }
  await runAction('lamb', 'farm', lamb)
  const rows = await logged()
  const from = Date.now()

  const tap = { id, step: await lastId(id) }
  for (const _ of [1, 2]) expect(await runAction('undo', 'farm', tap), 'the step before it is the last one').toMatchObject({ kind: 'water_bag', at: waterBag.at })
  expect(await steps(id), 'the clock from before runs from its own start').toEqual(before)
  const after = await logged()
  expect(after.slice(0, -1)).toEqual(rows)
  expect(after.at(-1)).toEqual({ action: 'undo', actor: 'farm', lambing_id: id, at: expect.any(Date) })
  expect(after.at(-1)!.at.getTime()).toBeGreaterThanOrEqual(from)

  await runAction('lamb', 'farm', lamb) // the tap comes once more, late
  expect(await steps(id), 'an undone step stays undone').toEqual(before)
  await runAction('undo', 'farm', { id, step: await lastId(id) })
  await runAction('water_bag', 'farm', { ...waterBag, key: randomUUID() })
  expect((await steps(id))?.at(-1), 'a new tap logs it again').toMatchObject({ kind: 'water_bag' })
})

test('an undone «Ferdig» puts the lambing back, and an undone start takes it out for good', async () => {
  const { key, id, logged } = await begin('Søye 19')
  const before = await steps(id)
  for (const _ of [1, 2]) {
    const finish = { id, key: randomUUID(), at: Date.now() }
    const { id: step } = (await runAction('finish', 'farm', finish))!
    expect(await names()).not.toContain('Søye 19')
    await runAction('undo', 'farm', { id, step })
    expect(await runAction('finish', 'farm', finish), 'the same «Ferdig» sent again').toMatchObject({ kind: 'started' })
    expect(await steps(id)).toEqual(before)
  }
  await runAction('undo', 'farm', { id, step: await lastId(id) })
  expect(await names()).not.toContain('Søye 19')
  await runAction('start', 'farm', { key, name: 'Søye 19', at: Date.now() })
  expect(await names(), 'the same start sent again').not.toContain('Søye 19')
  for (const name of ['water_bag', 'lamb', 'finish'] as const)
    await expect(runAction(name, 'farm', { id, key: randomUUID(), at: Date.now() }), name).rejects.toMatchObject({ last: { kind: 'undone', at: before![0].at } })
  expect((await logged()).map(({ action }) => action)).toEqual(['finish', 'undo', 'finish', 'undo', 'undo'])
})

test('an undo that is refused, or has no log row, changes nothing', async () => {
  const { id, logged } = await begin('Søye 20')
  const other = await begin('Søye 21')
  const start = await lastId(id)
  const lamb = { id, key: randomUUID(), at: Date.now() }
  await runAction('lamb', 'farm', lamb)
  const before = await steps(id)
  const rows = await logged()
  const step = await lastId(id)

  await expect(runAction('undo', 'camera', { id, step })).rejects.toThrow('camera may not run undo')
  await expect(runAction('undo', 'farm', { id, step: 0.5 })).rejects.toThrow('Expected a step id')
  await expect(runAction('undo', 'farm', { id: 0.5, step })).rejects.toThrow('Expected a lambing id')
  await expect(runAction('undo', 'farm', { id: other.id, step }), 'the step of another lambing').rejects.toBeInstanceOf(Refused)
  await expect(runAction('undo', 'farm', { id, step: start }), 'a newer step has come').rejects.toMatchObject({ last: { kind: 'lamb', at: lamb.at } })
  const { query } = await database()
  await query('alter table action_log add constraint broken check (false) not valid')
  try {
    await expect(runAction('undo', 'farm', { id, step })).rejects.toThrow(/broken/)
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await steps(id)).toEqual(before)
  expect(await steps(other.id)).toHaveLength(1)
  expect(await logged()).toEqual(rows)
})

/** A start 23:50, a water bag 00:10 and a lamb 00:30 in Oslo, long ago. */
async function acrossMidnight(name: string) {
  const { id } = await begin(name)
  for (const kind of ['water_bag', 'lamb'] as const) await runAction(kind, 'farm', { id, key: randomUUID(), at: Date.now() })
  const ids = (await ongoing()).lambings.find((lambing) => lambing.id === id)!.steps.map((step) => step.id)
  const { query } = await database()
  for (const [i, time] of ['05T21:50:40Z', '05T22:10:20Z', '05T22:30:05Z'].entries()) await query('update step set at = $1 where id = $2', [`2026-04-${time}`, ids[i]])
  const before = (await log()).length
  return { id, ids, logged: async () => (await log()).slice(before) }
}
const times = async (id: number) => (await steps(id))!.map(({ at }) => new Date(at).toISOString().slice(8, 19))

test('a new time for a step is saved once with one log row, across midnight, and the steps keep their order', async () => {
  const { id, ids, logged } = await acrossMidnight('Søye 22')
  const from = Date.now()
  const change = { id, step: ids[1], at: Date.parse('2026-04-05T21:55:00Z') }
  for (const _ of [1, 2]) expect(await runAction('set_time', 'farm', change)).toMatchObject({ kind: 'lamb' })
  expect(await times(id)).toEqual(['05T21:50:40', '05T21:55:00', '05T22:30:05'])
  const rows = await logged()
  expect(rows).toEqual([{ action: 'set_time', actor: 'farm', lambing_id: id, at: expect.any(Date) }])
  expect(rows[0].at.getTime()).toBeGreaterThanOrEqual(from)

  // The same minute as the step before or after is allowed, whatever the seconds say, and so is now.
  await runAction('set_time', 'farm', { ...change, at: Date.parse('2026-04-05T21:50:00Z') })
  await runAction('set_time', 'farm', { ...change, at: Date.parse('2026-04-05T22:30:59Z') })
  await runAction('set_time', 'farm', { id, step: ids[2], at: Date.now() })
  await runAction('set_time', 'farm', { id, step: ids[0], at: Date.parse('2026-04-05T20:00:00Z') })
  expect((await steps(id))!.map(({ kind }) => kind)).toEqual(['started', 'water_bag', 'lamb'])
  expect(await logged()).toHaveLength(5)
})

test('a new time that breaks a rule, or has no log row, changes nothing', async () => {
  const { id, ids, logged } = await acrossMidnight('Søye 23')
  const other = await begin('Søye 24')
  const before = await steps(id)
  const at = Date.parse('2026-04-05T22:15:00Z')
  const good = { id, step: ids[1], at }
  const refused = (change: Partial<Input<'set_time'>>) => expect(runAction('set_time', 'farm', { ...good, ...change }), JSON.stringify(change)).rejects.toBeInstanceOf(Refused)

  await expect(runAction('set_time', 'camera', good)).rejects.toThrow('camera may not run set_time')
  await expect(runAction('set_time', 'farm', { ...good, step: 0.5 })).rejects.toThrow('Expected a step id')
  await expect(runAction('set_time', 'farm', { ...good, id: 0.5 })).rejects.toThrow('Expected a lambing id')
  await expect(runAction('set_time', 'farm', { ...good, at: NaN })).rejects.toThrow('Expected a time')
  await refused({ at: Date.parse('2026-04-05T21:49:59Z') }) // before the start
  await refused({ at: Date.parse('2026-04-05T22:31:00Z') }) // after the lamb
  await refused({ step: ids[0], at: Date.parse('2026-04-05T22:11:00Z') })
  await refused({ step: ids[2], at: Date.parse('2026-04-05T22:09:59Z') })
  await refused({ step: ids[2], at: Date.now() + 60_000 }) // in the future
  await refused({ id: other.id }) // the step of another lambing
  const { query } = await database()
  await query('alter table action_log add constraint broken check (false) not valid')
  try {
    await expect(runAction('set_time', 'farm', good)).rejects.toThrow(/broken/)
  } finally {
    await query('alter table action_log drop constraint broken')
  }
  expect(await steps(id)).toEqual(before)
  expect(await logged()).toHaveLength(1) // the start of the other one

  const { id: finished } = (await runAction('finish', 'farm', { id, key: randomUUID(), at: Date.now() }))!
  for (const step of [ids[1], finished]) await expect(runAction('set_time', 'farm', { ...good, step })).rejects.toMatchObject({ last: { kind: 'finished' } })
  await runAction('undo', 'farm', { id, step: finished })
  expect(await steps(id)).toEqual(before)
})
