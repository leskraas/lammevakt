import type { About, Around } from './api'
import { listBorn } from './births.server'
import { findMark, read } from './db.server'
import { nameOf, stepName } from './lambing'
import { ms, readState } from './lambings.server'
import { nightOf, toNight, type Helped, type Night, type Seen } from './night'
import { askCamera, farmCamera, toTime } from './receiver.server'
import { askLooked } from './silentTest.server'
import { TEN, tenOf } from './times'

/** What happened in the night. The pictures come from another question, so that they are there when the database isn't. */
export async function readNight(): Promise<Night> {
  const now = Date.now()
  const [state, looked, [{ seen, helped, marked, alerts }]] = await Promise.all([
    readState(),
    askLooked().catch(() => null), // the log has why
    read(
      'The night is not read',
      `select coalesce((select json_agg(json_strip_nulls(json_build_object('key', key, 'at', ${ms('at')}, 'from', ${ms('from_at')}, 'lambs', lambs, 'picture', picture, 'told', told, 'answer', answer,
          'isUndone', exists (select 1 from undone_step where undone_step.sighting = sighting.key) and not exists (select 1 from step where step.sighting = sighting.key)))) from sighting where at > now() - interval '8 days'), '[]') as seen,
        coalesce((select json_agg(json_strip_nulls(json_build_object('id', mark.id, 'at', ${ms('at')}, 'by', name))) from mark left join person on person.id = person_id where camera = $1 and kind = 'helped' and at > now() - interval '2 days'), '[]') as helped,
        coalesce((select json_agg(${ms('at')}) from mark where camera = $1 and kind = 'lamb' and at > now() - interval '8 days'), '[]') as marked,
        (select count(*)::int from alert where sent_at >= $2) as alerts`,
      [farmCamera(), new Date(nightOf(now).from).toISOString()],
    ),
  ])
  return toNight(state.lambings, seen as Seen[], helped as Helped[], marked as number[], alerts as number, looked, now)
}

/** How far before and after a moment its pictures go. */
const AROUND = TEN

async function aboutOf(asked: Around): Promise<About | null> {
  if ('mark' in asked) {
    const mark = await findMark(farmCamera(), { id: asked.mark })
    return mark ? { at: mark.at, kind: mark.kind } : null
  }
  if ('step' in asked) {
    const { born } = await listBorn(), lambing = born.find(({ id }) => id === asked.lambing)
    const i = lambing?.steps.findIndex(({ id }) => id === asked.step) ?? -1
    if (lambing && i >= 0) return { at: lambing.steps[i].at, name: stepName(lambing.steps, i), born: lambing, i }
    const end = (await readState()).lambings.find(({ id }) => id === asked.lambing), step = end?.steps.find(({ id }) => id === asked.step)
    return end && step ? { at: step.at, name: 'Ferdig', of: nameOf(end) } : null
  }
  const [seen] = await read('What the camera saw is not read', `select ${ms('at')} as at from sighting where key = $1`, [asked.sighting])
  return seen ? { at: seen.at, name: 'Lam' } : null
}

/** A moment, and every picture from ten minutes before it to ten minutes after. `pictures` is null when only they could not be fetched. */
export async function picturesAround(asked: Around) {
  const about = await aboutOf(asked)
  if (!about) return { about, now: Date.now(), pictures: null }
  const from = about.at - AROUND, to = about.at + AROUND
  const tens: string[] = []
  for (let ten = Math.floor(from / TEN) * TEN; ten <= to; ten += TEN) tens.push(tenOf(ten))
  // The receiver gives whole ten minutes, and for its own clock the last of them says what «now» is.
  const answers = await Promise.all(tens.map((ten) => askCamera(`ten-minutes/${ten}`, async (answer) => {
    const { now, pictures } = await answer.json()
    return { now: toTime(now), pictures: pictures.map(({ id, receivedAt }: { id: string; receivedAt: string }) => ({ id, receivedAt: toTime(receivedAt) })) as { id: string; receivedAt: number }[] }
  }))).catch(() => null)
  return { about, now: answers?.at(-1)?.now ?? Date.now(), pictures: answers && answers.flatMap(({ pictures }) => pictures).filter(({ receivedAt }) => receivedAt >= from && receivedAt <= to) }
}
