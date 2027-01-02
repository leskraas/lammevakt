import { lambAlertsAreOn } from './alerts.server'
import { randomBytes, randomInt } from 'node:crypto'
import { getRequestIP, getRequestUrl } from '@tanstack/react-start/server'
import { changeWhoIsIn, read, type Statement } from './db.server'
import { forgetFarm, hashOf, isToken, judge, keepToken, keptToken, type Who } from './door.server'
import { tellReceiver } from './receiver.server'

const token = () => randomBytes(32).toString('base64url')

/** The list has a new number. By the clock too, so a new database never starts below what the receiver has. */
const NEXT = 'update access_list set number = greatest(number + 1, (extract(epoch from clock_timestamp()) * 1000)::bigint)'
/** Whether an invitation still lets somebody in. Not when the one who made it has been removed since. */
const GOOD = "(used_at is null and invitation.made_at > now() - interval '24 hours' and not exists (select 1 from person giver where giver.id = from_person and giver.removed_at is not null))"
/** A tap sent again this soon is the same tap: its answer was lost on the way. */
const AGAIN = "(made_with = $2 and made_at > now() - interval '10 minutes')"
const WAITS = "knock.made_at > now() - interval '10 minutes'"
/** The person with access `$n`, unless removed meanwhile. */
const personOf = (n: number) => `(select person.id from access join person on person.id = person_id where access.id = $${n} and removed_at is null)`

/** The access of the one who asks. A phone with only the farm's code may see the barn, but not decide who else may. */
export function accessOf(who: Who | undefined) {
  if (!who || !('access' in who)) throw new Error('Only for somebody who is in with a name')
  return who.access
}

/* What the invitation page asks, from anybody. */

/** `lambs`: lambs are alerted about, so the welcome may say so. */
export type Seen = { lambs?: boolean } & ({ state: 'in' | 'farm' | 'used' | 'removed' | 'stranger' | 'first' } | { state: 'invited'; by: string })
/** With neither to ask, the page says that it gets no answer. */
export const NO_ANSWER = 'no answer'

const tapOf = (key: unknown, invitation: unknown) => (isToken(key) ? hashOf(`${key} ${isToken(invitation) ? invitation : ''}`) : null)

/** What this device sees. It uses nothing up, however often it is asked. */
export async function whatIsSeen({ invitation, key }: { invitation?: unknown; key?: unknown }): Promise<Seen> {
  const judged = await judge()
  if (judged.state === 'unknown') throw new Error(NO_ANSWER)
  if (judged.state === 'in' || judged.state === 'farm') return { state: judged.state }
  if (!isToken(invitation)) return { state: judged.state }
  const [found] = await read(
    'The invitation is not read',
    `select name as by, (${GOOD} or exists (select 1 from access where ${AGAIN})) as good from invitation left join person on person.id = from_person where invitation.hash = $1`,
    [hashOf(invitation), tapOf(key, invitation)],
  )
  if (!found?.good) return { state: 'used' }
  return found.by === null ? { state: 'first', ...(lambAlertsAreOn() && { lambs: true }) } : { state: 'invited', by: found.by }
}

/** A given name, as it stands on everybody's list, or null. */
function toName(given: unknown) {
  const name = typeof given === 'string' ? given.normalize('NFC').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim() : ''
  return name && name.length <= 24 ? name : null
}

/** Lets one person in, with an invitation or with the farm's code from before. `key` is the phone's own for this tap: the same again gives the same person a new token in place of one that got lost. */
export async function join({ name: given, invitation, key }: { name?: unknown; invitation?: unknown; key?: unknown }): Promise<{ state: 'in' | 'used' }> {
  const name = toName(given), judged = await judge()
  if (judged.state === 'unknown') throw new Error(NO_ANSWER)
  if (judged.state === 'in') return { state: 'in' }
  const farm = judged.state === 'farm', used = farm ? undefined : invitation
  const tap = tapOf(key, used)
  if (!name || !tap) throw new Error('Not a name and a key')
  const mine = token()
  const [let_in] = await changeWhoIsIn(
    'Nobody is let in',
    // With the farm's code it is the same tap however late: such a phone is in meanwhile, and its page may ask for the name an hour after.
    [`with again as (update access set hash = $1 where ${AGAIN} or ($4::boolean and made_with = $2) returning id),
      ticket as (select id from invitation where hash = $3 and ${GOOD} and not exists (select 1 from again)),
      way as (select id from ticket union all select null where $4::boolean and not exists (select 1 from again)),
      who as (insert into person (name) select $5 from way returning id),
      added as (insert into access (person_id, hash, made_with) select id, $1, $2 from who returning id),
      spent as (update invitation set used_at = now() where id in (select id from ticket)),
      numbered as (${NEXT} where exists (select 1 from again) or exists (select 1 from added))
      select id from again union all select id from added`,
    [hashOf(mine), tap, isToken(used) ? hashOf(used) : null, farm, name]],
  )
  if (!let_in) return { state: 'used' }
  keepToken(mine)
  forgetFarm()
  return { state: 'in' }
}

/** Where the question comes from. One home has one address, or with IPv6 the same first half. */
function network() {
  const ip = getRequestIP({ xForwardedFor: true }) ?? ''
  if (!ip.includes(':') || ip.includes('.')) return ip.replace(/^::ffff:/, '')
  const [front, back] = ip.split('::')
  const parts = front.split(':')
  if (back !== undefined) parts.push(...Array(Math.max(0, 8 - parts.length - back.split(':').length)).fill('0'), ...back.split(':'))
  return parts.slice(0, 4).map((part) => parseInt(part || '0', 16).toString(16)).join(':')
}

const KINDS = ['phone', 'pc', 'home'] as const
export type Device = (typeof KINDS)[number]
export type Knock = { state: 'waits'; id: string; number: number } | { state: 'in' | 'farm' | 'removed' | 'full' }

/** A device that waits for a yes from a phone that is in. It gets its token now, and the token opens nothing until then. */
export async function knock({ kind }: { kind?: unknown }): Promise<Knock> {
  if (!KINDS.includes(kind as Device)) throw new Error('Not a device')
  const judged = await judge()
  if (judged.state === 'unknown') throw new Error(NO_ANSWER)
  if (judged.state !== 'stranger') return { state: judged.state }
  const mine = token(), id = randomBytes(16).toString('base64url'), number = randomInt(10, 100), before = keptToken()
  const [waits] = await changeWhoIsIn(
    'The device can’t wait',
    [`delete from knock where not (${WAITS}) or hash = $1`, [before ? hashOf(before) : null]],
    ['insert into knock (id, hash, kind, number, net) select $1, $2, $3, $4::int, $5 where (select count(*) from knock where answer is null) < 20 returning id', [id, hashOf(mine), kind, number, network()]],
  )
  if (!waits) return { state: 'full' }
  keepToken(mine)
  return { state: 'waits', id, number }
}

export type Answer = { state: 'in' | 'no' | 'gone' | 'waits' } | { state: 'seen'; number: number }

/** Whether somebody has answered the device that asks. One question to the database. */
export async function answered(): Promise<Answer> {
  const mine = keptToken()
  if (!mine) return { state: 'gone' }
  const [{ in: isIn, knock: found }] = await read(
    'The answer is not read',
    `select exists (select 1 from access join person on person.id = person_id where hash = $1 and removed_at is null) as in,
      (select json_build_object('number', number, 'seen', seen_at is not null, 'answer', answer) from knock where hash = $1 and ${WAITS}) as knock`,
    [hashOf(mine)],
  )
  if (isIn) return { state: 'in' }
  if (!found) return { state: 'gone' }
  if (found.answer === false) return { state: 'no' }
  return found.seen ? { state: 'seen', number: found.number } : { state: 'waits' }
}

/* What a phone that is in asks. */

export type Person = { id: number; name: string; joinedAt: number; me: boolean; state: 'in' | 'removed' | 'leaving' }

/** `leaving`: removed, but the receiver doesn't know it yet, and still lets them see the pictures. */
const LEAVING = 'coalesce(removed_in > (select told from access_list), false)'

/** Everybody who is in, oneself first, and who was removed in the last day, so that it can be undone. */
export async function listPeople(access: number): Promise<Person[]> {
  const ask = () => read(
    'Who is in is not read',
    `select id, name, extract(epoch from joined_at)::float8 * 1000 as "joinedAt", id = ${personOf(1)} as me,
      case when removed_at is null then 'in' when ${LEAVING} then 'leaving' else 'removed' end as state
     from person where removed_at is null or removed_at > now() - interval '1 day' or ${LEAVING} order by me desc, person.id`,
    [access],
  )
  const people = await ask()
  if (people.some(({ state }) => state === 'leaving') && (await isTold())) return (await ask()) as Person[]
  return people as Person[]
}

const isTold = () => tellReceiver().then(() => true, () => false) // the log has why

/** Shuts one person out, on every device. Done only when the receiver knows it too: until then the answer is `leaving`, and it is safe to ask again. Never oneself, so somebody is always left. */
export async function removePerson(access: number, id: number): Promise<Person['state']> {
  const [found] = await changeWhoIsIn(
    'Nobody is removed',
    [`with numbered as (${NEXT} where exists (select 1 from person where id = $1 and removed_at is null and id <> ${personOf(2)}) returning number)
      update person set removed_at = now(), removed_in = number from numbered where id = $1`, [id, access]],
    [`select removed_at is not null as removed, ${LEAVING} as leaving from person where id = $1`, [id]],
  )
  if (!found?.removed) return 'in'
  return found.leaving && !(await isTold()) ? 'leaving' : 'removed'
}

/** «Angre». Without the receiver it holds too: the door asks the database about somebody the receiver doesn't know. */
export async function takeBackPerson(access: number, id: number) {
  await changeWhoIsIn(
    'Nobody is taken back',
    [`with numbered as (${NEXT} where exists (select 1 from person where id = $1 and removed_at is not null) and ${personOf(2)} is not null returning number)
      update person set removed_at = null, removed_in = null from numbered where id = $1`, [id, access]],
  )
}

/** A new way in for one person, as a link. Only its hash is kept, and the token stands after the `#`, which no server is sent. `access` is missing for the owner's command. */
export async function invite(access?: number) {
  const secret = token()
  const values: Statement = access === undefined
    ? ['insert into invitation (hash) values ($1) returning id', [hashOf(secret)]]
    : [`insert into invitation (hash, from_person) select $1, me from ${personOf(2)} as me(me) where me is not null returning id`, [hashOf(secret), access]]
  const [made] = await changeWhoIsIn('No invitation is made', ["delete from invitation where made_at < now() - interval '30 days'"], values)
  if (!made) throw new Error('No invitation is made')
  return `${getRequestUrl({ xForwardedProto: true }).origin}/inn#${secret}`
}

export type Asking = { id: string; number: number; kind: Device }

/** The device whose code this phone has read. The device shows its number from now on. */
export async function openKnock(id: string): Promise<Asking | null> {
  const [found] = await changeWhoIsIn('The question is not read', [`update knock set seen_at = now() where id = $1 and answer is null and ${WAITS} returning id, number, kind`, [id]])
  return (found as Asking | undefined) ?? null
}

/** The phone's own Home Screen app that waits, for its Safari. Only from the same network, so that a stranger can't put a question on the farmer's phone. */
export async function knockFromHome(): Promise<string | null> {
  const net = network()
  if (!net) return null
  const [found] = await read('Who waits is not read', `select id from knock where kind = 'home' and net = $1 and answer is null and ${WAITS} order by made_at desc limit 1`, [net], 3_000)
  return found?.id ?? null
}

/** Answers a device that waits. A yes lets it in as the same person. False when it no longer waits. The same answer sent again is done already: the first one's own answer was lost on the way. */
export async function answerKnock(access: number, id: string, yes: boolean) {
  const [done] = await changeWhoIsIn(
    'The device is not answered',
    [`with me as (select me from ${personOf(3)} as me(me) where me is not null),
      asked as (update knock set answer = $2 where id = $1 and answer is null and ${WAITS} and exists (select 1 from me) returning hash),
      added as (insert into access (person_id, hash) select me, hash from me, asked where $2 returning id),
      numbered as (${NEXT} where exists (select 1 from added))
      select 1 from asked union all
      select 1 from knock, me where id = $1 and answer = $2 and (not $2 or exists (select 1 from access where access.hash = knock.hash and person_id = me))`, [id, yes, access]],
  )
  return !!done
}
