import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'
import { isIPv6 } from 'node:net'
import { getRequestHeader, getRequestIP, getRequestUrl } from '@tanstack/react-start/server'
import { change, changeInTurn, read } from './db.server'
import { giveReceiverList, isOnReceiversList, receiverKey } from './receiver.server'

/** Who asks, as the door lets them through: a person, by the hash of the access this phone or PC has, a phone with the farm's old code, or the receiver. */
export type Who = { is: 'person'; hash: string } | { is: 'farm' } | { is: 'receiver' }

/** What a phone, a PC or an invitation holds. We keep only its hash. */
export const newToken = () => randomBytes(32).toString('base64url')
export const isToken = (text: unknown): text is string => typeof text === 'string' && /^[\w-]{43}$/.test(text)
export const hashOf = (token: string) => createHash('sha256').update(token).digest('hex')

/** The next number of the list. It follows the clock, so a list from a new database, or one set back in time, still has a higher number than the receiver's. */
const NEXT = `(select greatest(number + 1, (extract(epoch from clock_timestamp()) * 1000)::bigint) from list)`
const IS_IN = `select access.person from access join person on person.id = access.person where person.removed_at is null and access.hash`

/** `in`, `removed`, `unknown`, or `silent` when neither the receiver nor the database can say. */
export async function standingOf(token: string): Promise<'in' | 'removed' | 'unknown' | 'silent'> {
  if (!isToken(token)) return 'unknown'
  const hash = hashOf(token)
  if (await isOnReceiversList(hash)) return 'in'
  try {
    const [found] = await read('Who asks is not known', 'select removed_at is not null as removed from access join person on person.id = access.person where hash = $1', [hash], 3_000)
    if (!found) return 'unknown'
    if (found.removed) return 'removed'
  } catch {
    return 'silent'
  }
  await giveList() // it has none, or an older one, and would send every question here
  return 'in'
}

/** Gives the receiver the list as the database has it now. */
export async function giveList() {
  try {
    const [list] = await read('The list is not read', `select number::float8 as number, told::float8 as told, array(select hash from access join person on person.id = access.person where removed_at is null) as hashes from list`, [])
    if (!list) return 'silent'
    const said = await giveReceiverList(list.number, list.hashes)
    if (said === 'told' && list.told < list.number) await change('What the receiver has is not stored', 'update list set told = greatest(told, $1)', [list.number])
    return said
  } catch {
    return 'silent' // the log has it
  }
}

export type Person = {
  id: number
  name: string
  joinedAt: number
  isMe: boolean
  /** `leaving`: removed here, but the receiver has not said that it knows, so the pictures may still open for them. */
  state: 'in' | 'out' | 'leaving'
}

/** Everybody who is in or was, in the order they came. A removal the receiver has not taken is tried again first. */
export async function listPeople(hash: string): Promise<Person[]> {
  const ask = () =>
    read('Who is in is not read', `select id, name, extract(epoch from made_at)::float8 * 1000 as "joinedAt", id = (select person from access where hash = $1) as "isMe",
      removed_at is not null as out, coalesce(removed_in > (select told from list), false) as untold from person order by id`, [hash])
  let people = await ask()
  if (people.some(({ untold }) => untold)) {
    const said = await giveList()
    // A receiver from before the list has none to take anybody off.
    if (said !== 'silent') people = said === 'old' ? people.map((one) => ({ ...one, untold: false })) : await ask()
  }
  return people.map(({ out, untold, ...one }) => ({ ...one, state: untold ? 'leaving' : out ? 'out' : 'in' }) as Person)
}

/**
 * Shuts a person out, on every phone and PC they have. Safe to send twice. Nobody can remove themselves, and only one who is in
 * can remove, so the last one always stays: two who remove each other at once take turns, and the second is then out.
 */
export async function removePerson(id: number, hash: string) {
  await changeInTurn('Nobody is removed', `with me as (${IS_IN} = $2),
      gone as (update person set removed_at = now(), removed_in = ${NEXT} where id = $1 and removed_at is null and exists (select from me) and id <> (select person from me) returning removed_in)
    update list set number = gone.removed_in from gone`, [id, hash])
  return listPeople(hash)
}

/** Lets a person in again, with the phones and alerts they had. */
export async function restorePerson(id: number, hash: string) {
  await changeInTurn('Nobody is let in again', `with back as (update person set removed_at = null, removed_in = null where id = $1 and removed_at is not null and exists (${IS_IN} = $2) returning id)
    update list set number = ${NEXT} from back`, [id, hash])
  await giveList()
  return listPeople(hash)
}

/** A new invitation from the person with this access, or without one from the receiver's machine. Only the hash is kept, so it can't be shown again. */
export async function newInvitation(hash?: string) {
  const token = newToken()
  const [made] = await (hash
    ? change('No invitation is made', `insert into invitation (hash, by_person) select $1, person from (${IS_IN} = $2) as me returning id`, [hashOf(token), hash])
    : change('No invitation is made', 'insert into invitation (hash) values ($1) returning id', [hashOf(token)]))
  if (!made) throw new Error('No invitation is made')
  return token
}

/** The link to a page that is shut to strangers, with what it carries after the `#`, which no server is sent. */
export const linkTo = (path: string, carries: string) => `${getRequestUrl({ xForwardedProto: true }).origin}${path}#${carries}`

/** Not used, not a day old, and not from somebody who has since been removed: else they could make one first and come back by it. */
const WORKS = `used_at is null and invitation.made_at > now() - interval '24 hours'
  and not exists (select from person where person.id = by_person and removed_at is not null)`

/** Whom an invitation is from, null for the owner's, or undefined when it doesn't work. Looking uses nothing up. */
export async function invitedBy(token: unknown): Promise<string | null | undefined> {
  if (!isToken(token)) return
  const [found] = await read('The invitation is not read', `select (select name from person where id = by_person) as name from invitation where hash = $1 and ${WORKS}`, [hashOf(token)])
  return found && found.name
}

/** The name as it is shown to the others, or null. */
export function toName(text: unknown) {
  if (typeof text !== 'string') return null
  const name = text.normalize('NFC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim()
  return name && [...name].length <= 24 ? name : null
}

/**
 * Makes a new person with an access, and gives its token: by an invitation, which is then used up, or as a phone with the farm's code.
 * `tap`: what the device made up before the tap. The same again within 10 minutes is a tap whose answer was lost, and gets a new token for the
 * access it made. Null when the invitation doesn't work.
 */
export async function join(name: string, tap: string, by: { invitation: string } | 'farm') {
  const token = newToken()
  const invitation = by === 'farm' ? null : hashOf(by.invitation)
  const [came] = await changeInTurn('Nobody came in', `with
      again as (update access set hash = $1 from person where person.id = access.person and removed_at is null and tap = $2 and access.made_at > now() - interval '10 minutes' returning access.person),
      renamed as (update person set name = $3 from again where person.id = again.person),
      used as (update invitation set used_at = now() where hash = $4 and ${WORKS} and not exists (select from again) returning id),
      newcomer as (insert into person (name) select $3 where not exists (select from again) and ($5 or exists (select from used)) returning id),
      let_in as (insert into access (person, hash, tap) select id, $1, $2 from newcomer returning person)
    update list set number = ${NEXT} where exists (select from again) or exists (select from let_in) returning number`, [hashOf(token), hashOf(tap), name, invitation, by === 'farm'])
  if (!came) return null
  await giveList()
  return token
}

export type Device = 'pc' | 'phone' | 'home'
export type Knock = { id: string; number: number; device: Device }

const WAITS = `answer is null and made_at > now() - interval '10 minutes'`

/**
 * Where the question comes from, so that only a page on the same network is asked about a Home Screen. A hash with our key, so the
 * address itself is not kept. A phone changes the last half of its IPv6 address, and has the first half from its network.
 */
function near() {
  const address = getRequestIP({ xForwardedFor: true }) ?? ''
  const written = isIPv6(address) && URL.parse(`http://[${address}]`)?.hostname.slice(1, -1)
  return createHmac('sha256', receiverKey() ?? '').update((written && firstHalf(written)) || address).digest('hex')
}

/** The first 64 bits of an IPv6 address, or nothing for one that starts with zeros: those are this machine, or an IPv4 address. */
function firstHalf(address: string) {
  const [before, after] = address.split('::')
  const parts = before.split(':')
  if (after !== undefined) parts.push(...Array(8 - parts.length - after.split(':').filter(Boolean).length).fill('0'))
  return before && parts.slice(0, 4).join(':')
}

/** A device without access asks to be let in, and gets the token that opens when somebody says yes. Null when too many wait: 20 in all, and 5 from one network, so that one stranger can't take every place. */
export async function knock(device: Device, last?: string): Promise<(Knock & { token: string }) | null> {
  const token = newToken()
  const [made] = await changeInTurn('Nobody waits', `with old as (delete from knock where made_at < now() - interval '1 day' or (hash = $6 and answer is null))
    insert into knock (id, hash, number, device, near) select $1, $2, $3::int, $4, $5
      where (select count(*) from knock where ${WAITS}) < 20 and (select count(*) from knock where ${WAITS} and near = $5) < 5
    returning id, number, device`, [randomBytes(16).toString('base64url'), hashOf(token), randomInt(10, 100), device, near(), last ? hashOf(last) : null])
  return made ? ({ ...made, token } as Knock & { token: string }) : null
}

/** How the device with this token stands: still waiting, seen by a phone that is in, answered, or gone. */
export async function knockOf(token: string): Promise<(Knock & { state: 'waiting' | 'seen' | 'yes' | 'no' | 'gone' }) | null> {
  if (!isToken(token)) return null
  const [found] = await read('Who waits is not read', `select id, number, device, coalesce(answer, case when not (${WAITS}) then 'gone' when seen_at is null then 'waiting' else 'seen' end) as state from knock where hash = $1`, [hashOf(token)])
  return (found as never) ?? null
}

/** The device a phone that is in is asked about: by the id in its QR code, or without one the newest Home Screen on the same network. */
export async function lookAtKnock(id: string | undefined): Promise<Knock | null> {
  const [found] = await change('Who waits is not read', `update knock set seen_at = coalesce(seen_at, now())
    where id = (select id from knock where ${WAITS} and ${id ? 'id = $1' : "device = 'home' and near = $1"} order by made_at desc limit 1) returning id, number, device`, [id ?? near()])
  return (found as Knock) ?? null
}

/** Lets a waiting device in as the person who says so, or turns it away. False when it no longer waits. */
export async function answerKnock(id: string, isYes: boolean, hash: string) {
  const [answered] = await changeInTurn('The answer is not stored', `with me as (${IS_IN} = $3),
      answered as (update knock set answer = $2 where id = $1 and ${WAITS} and exists (select from me) returning hash),
      let_in as (insert into access (person, hash) select me.person, answered.hash from me, answered where $2 = 'yes' returning id),
      listed as (update list set number = ${NEXT} where exists (select from let_in))
    select hash from answered`, [id, isYes ? 'yes' : 'no', hash])
  if (answered && isYes) await giveList()
  return !!answered
}

/** From a page of our own: another site can't send this for a phone that is in. */
export function isFromOurPage() {
  const origin = getRequestHeader('origin')
  return !!origin && URL.canParse(origin) && new URL(origin).host === getRequestHeader('host') && !!getRequestHeader('content-type')?.startsWith('application/json')
}
