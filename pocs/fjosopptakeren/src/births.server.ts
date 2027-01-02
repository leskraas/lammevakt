import { read } from './db.server'
import { settle } from './alarm.server'
import { allBorn, type Born } from './lambing'
import { ms, readState } from './lambings.server'
import { askLooked } from './silentTest.server'
import { toSeason, type Found, type Season } from './season'

/** Every lambing, the last one to begin first. One farm's are few enough to come in one answer. */
export async function listBorn(): Promise<{ now: number; born: Born[] }> {
  const now = Date.now(), state = await readState()
  if (state.farm.told < state.number) await settle(state) // the receiver could not be told of the last change
  return { now, born: allBorn(state, now) }
}

/** An alert about a lambing: when it came, or was due, its words, and who answered. `rang`: the answer was given to the emergency alert, so nobody knows whose it is. `why`: it is not sent. */
export type Told = { at: number; title: string; isSent: boolean; by?: string; rang?: boolean; answeredAt?: number; why?: 'trying' | 'nobody' | 'late' }

/** One lambing with its alerts, or null when it is taken back or never was. */
export async function findBorn(id: number): Promise<{ now: number; born: Born | null; alerts: Told[] }> {
  const [{ now, born }, alerts] = await Promise.all([
    listBorn(),
    read(
      'The alerts are not read',
      `select ${ms('coalesce(sent_at, due_at)')} as at, title, sent_at is not null as "isSent", name as by, answered_at is not null and answered_by is null as rang, ${ms('answered_at')} as "answeredAt",
         case when sent_at is not null then null when not_sent = 'nobody' then 'nobody' when stopped_at is null then 'trying' else 'late' end as why
       from alert left join person on person.id = answered_by where lambing_id = $1 and due_at <= now()
         and not exists (select 1 from undone_step where undone_step.key = alert.key) order by due_at, alert.id`,
      [id],
    ),
  ])
  return { now, born: born.find((one) => one.id === id) ?? null, alerts: alerts.map((alert) => Object.fromEntries(Object.entries(alert).filter(([, value]) => value !== null))) as Told[] }
}

/** The season's numbers. A find is wrong when what it logged has been taken back, or a person has said so. */
export async function countSeason(): Promise<Season> {
  const [{ now, born }, looked, [{ found, alerted }]] = await Promise.all([
    listBorn(),
    askLooked().catch(() => null), // the log has why
    read(
      'The season is not read',
      `select coalesce((select json_agg(json_build_object('at', extract(epoch from at)::float8 * 1000, 'told', told,
          'isWrong', answer is false or (exists (select 1 from undone_step where undone_step.sighting = sighting.key) and not exists (select 1 from step where step.sighting = sighting.key)))) from sighting), '[]') as found,
        coalesce((select json_agg(distinct lambing_id) from alert where moment = 'born' and cardinality(got) > 0), '[]') as alerted`,
      [],
    ),
  ])
  return toSeason(born, found as Found[], alerted as number[], looked, now)
}
