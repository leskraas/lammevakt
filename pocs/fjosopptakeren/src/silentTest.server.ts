import { lambAlertsAreOn, tellReport } from './alerts.server'
import { read, transact } from './db.server'
import { ms, type Read } from './lambings.server'
import { askCamera, toTime } from './receiver.server'
import { ENOUGH, silentTest, type Looked, type Seen, type SilentTest } from './silentTest'
import { inNorway } from './times'

/** When it was looked for lambs. Throws without an answer: then nobody knows what was missed. */
export const askLooked = () =>
  askCamera('looked', async (answer): Promise<Looked & { on: boolean }> => {
    const { on, since, blind } = await answer.json()
    return { on: on === true, since: since ? toTime(since) : undefined, blind: blind.map(({ from, to }: { from: string; to: string | null }) => ({ from: toTime(from), to: to === null ? undefined : toTime(to) })) }
  })

/** `on`: somebody looks now. `noteAt`: the last note of the last day, for the way to it. */
export type Proof = SilentTest & { on: boolean; noteAt?: number }
/** The silent test as it stands. A find that was alerted about is right until somebody takes it back. */
export async function countSilent(): Promise<Proof> {
  const [looked, [{ seen, marks }]] = await Promise.all([
    askLooked(),
    read(
      'The silent test is not read',
      `select coalesce((select json_agg(json_strip_nulls(json_build_object('at', ${ms('at')}, 'lambs', lambs, 'told', told,
          'isRight', case when answer is not null then answer when told then exists (select 1 from step where step.sighting = sighting.key) end))) from sighting), '[]') as seen,
        coalesce((select json_agg(${ms('at')}) from mark where kind = 'lamb'), '[]') as marks`,
      [],
    ),
  ])
  const now = Date.now(), notes = (seen as (Seen & { told: boolean })[]).filter(({ told, at }) => !told && at > now - 86_400_000)
  return { ...silentTest(seen as Seen[], marks as number[], looked, now), on: looked.on, noteAt: notes.length ? Math.max(...notes.map(({ at }) => at)) : undefined }
}

/** It is told about by day, in the hour from noon. Only until it has been told, and never once lamb alerts are on. */
export function isToBeJudged({ farm }: Read, now: number) {
  const isNow = !lambAlertsAreOn() && farm.reported === undefined && farm.toFind >= ENOUGH.lambs && inNorway(now).hour === 12
  return isNow && (farm.judged === undefined || now - farm.judged > 2 * 3_600_000)
}

/** One message with the numbers, the first time the bar is passed. Lamb alerts stay off: only the owner turns them on. True when there is no more to do today. */
export async function tellWhenPassed(): Promise<boolean> {
  const test = await countSilent()
  if (test.isPassed && !(await tellReport(test))) return false
  await transact([['update farm set judged_at = now(), reported_at = case when $1::boolean then now() end', [test.isPassed]]])
  return true
}
