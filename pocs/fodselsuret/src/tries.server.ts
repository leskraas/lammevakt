import { database } from './db.server'

/** What a try of the farm's code is answered. `until` is in ms. */
export type Said = { state: 'in' | 'wrong' } | { state: 'refused'; until: number }

/**
 * Counts a wrong code, and says whether the phone gets in. The tenth wrong code within 10 minutes makes every try refused
 * for 10 minutes, the right code too, and no try makes that longer. It is one count for the whole farm, in the database,
 * since the app may run in several copies.
 */
export async function countTry(right: boolean, now = Date.now()): Promise<Said> {
  const at = new Date(now).toISOString()
  // Every try locks the row first, so many at once are answered one by one, each after seeing what the last one left. The right
  // code waits too: or it would get in among the wrong ones while they are still being counted.
  const [, counted, refused] = await (await database()).transaction([
    ['select 1 from code_tries for update', []],
    [
      `update code_tries set (wrong, refused_until) = (
         select case when cardinality(tried) < 10 then tried else '{}' end,
           case when cardinality(tried) >= 10 then $2::timestamptz + interval '10 minutes' end
         from (select array(select w from unnest(wrong) w where w > $2::timestamptz - interval '10 minutes') || $2::timestamptz as tried) t
       ) where not $1::boolean and (refused_until is null or refused_until <= $2::timestamptz) returning 1`,
      [right, at],
    ],
    ['select extract(epoch from refused_until)::float8 * 1000 as until from code_tries where refused_until > $1::timestamptz', [at]],
  ])
  if (!refused.length) return { state: right ? 'in' : 'wrong' }
  if (counted.length) console.info('farm codes refused for 10 minutes, after 10 wrong ones')
  return { state: 'refused', until: (refused[0] as { until: number }).until }
}
