import { read, type Statement } from './db.server'
import type { State } from './lambing'

/**
 * `person`: the one whose access it is. `farm`: what stands once for all. `told`: the last number the receiver has. `again`: an alert nobody answers goes to the next
 * person. `reported`: when the silent test was told to be passed. `judged`: when it was last looked at for that. `toFind`: how many lambs people have marked or said yes to.
 */
export type Read = State & { person: number | null; farm: { told: number; again: boolean; reported?: number; judged?: number; toFind: number } }

export const ms = (time: string) => `extract(epoch from ${time})::float8 * 1000`

/** The lambings as they are, and the person with this access. One question, so all of it is from the same moment. */
export async function readState(access?: number): Promise<Read> {
  const [found] = await read(
    'The lambings are not read',
    `select (select number::float8 from farm) as number,
      (select person.id from access join person on person.id = person_id where access.id = $1 and removed_at is null) as person,
      coalesce((select json_agg(json_strip_nulls(json_build_object('id', l.id, 'key', l.key, 'name', case when name_key is null or exists (select 1 from step where lambing_id = l.id and key = name_key) then l.name end,
        'clockAt', ${ms('clock_at')}, 'taken', case when taken_by is not null then json_build_object('person', taken_by, 'by', p.name, 'at', ${ms('taken_at')}, 'accesses', coalesce((select json_agg(id) from access where person_id = taken_by), '[]')) end,
        'steps', coalesce((select json_agg(json_strip_nulls(json_build_object('id', s.id, 'lambing', s.lambing_id, 'kind', s.kind, 'at', ${ms('s.at')}, 'from', ${ms('s.from_at')}, 'late', s.late, 'key', s.key, 'madeAt', ${ms('s.made_at')},
          'camera', s.actor = 'camera', 'by', who.name, 'corrected', fixer.name, 'sighting', s.sighting, 'picture', seen.picture)))
          from step s left join person who on who.id = s.person_id left join person fixer on fixer.id = s.corrected_by left join sighting seen on seen.key = s.sighting where s.lambing_id = l.id), '[]'))))
        from lambing l left join person p on p.id = taken_by), '[]') as lambings,
      coalesce((select json_agg(json_build_object('key', key, 'lambing', lambing_id, 'step', id)) from undone_step where key is not null), '[]') as undone,
      coalesce((select json_agg(json_strip_nulls(json_build_object('id', id, 'lambing', lambing_id, 'key', key, 'moment', moment, 'due', ${ms('due_at')}, 'title', title, 'body', body, 'picture', picture, 'sent', ${ms('sent_at')}, 'got', got, 'missing', missing,
        'again', again, 'answered', ${ms('answered_at')}, 'stopped', ${ms('stopped_at')}, 'notSent', not_sent, 'receipt', receipt, 'rings', rings)) order by id)
        from alert where stopped_at is null or rings or due_at > now() - interval '3 days'), '[]') as alerts,
      coalesce((select json_agg(one order by one.id) from (select person.id, person.name, bool_or(wants_lambs) as lambs, bool_or(wants_limits) as limits
        from phone join access on access.id = access_id join person on person.id = person_id where removed_at is null group by person.id) one), '[]') as people,
      (select json_strip_nulls(json_build_object('told', told::float8, 'again', again_next, 'reported', ${ms('reported_at')}, 'judged', ${ms('judged_at')},
        'toFind', (select count(*) from mark where kind = 'lamb') + (select count(*) from sighting where answer))) from farm) as farm`,
    [access ?? null],
  )
  return found as Read
}

const NEXT = 'greatest(number + 1, (extract(epoch from clock_timestamp()) * 1000)::bigint)'
/** What became of an alert is shown with the lambings, so an open page must hear of it. It rests on nothing that was read. */
export const ANOTHER_NUMBER: Statement = [`update farm set number = ${NEXT}`]
/** First in every change to the lambings. By the clock too, so a new database never starts below what the receiver has. Without the number that was read, it divides by 0 and nothing is saved. */
export const nextNumber = (read: number): Statement =>
  [`with moved as (update farm set number = ${NEXT} where number = $1 returning 1) select 1 / (select count(*) from moved)`, [read]]
/** The number is another than the one that was read: somebody changed the lambings meanwhile. */
export const isBehind = (error: unknown) => (error as { code?: string }).code === '22012'

