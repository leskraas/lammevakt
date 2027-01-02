import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { read } from './db.server'
import { findOnReceiver, receiverKey, tellReceiver } from './receiver.server'
import { noAnswerPage, onwardsPage, wayIn } from './ShutPage.server'

/** Who asks: a phone with an access of its own, one that only has the farm's code, or the receiver. */
export type Who = { access: number } | { farm: true } | { receiver: true }

/** One spelling for an address, whatever capitals, slashes and %-codes it was written with: the router opens the same page for them all. */
function plain(pathname: string) {
  try {
    pathname = decodeURIComponent(pathname)
  } catch {} // no address of ours
  return `/${pathname.toLowerCase().split('/').filter(Boolean).join('/')}`
}

/** What is open to anybody, and holds nothing of the farm's: the invitation page and what it asks. Exactly as written here, so all else is shut. */
const OPEN = ['GET /inn', 'POST /inn/hvem', 'POST /inn/bli-med', 'POST /inn/bank', 'POST /inn/svar']
/** What the receiver may ask, with the key it shares with the app, and nobody else (ADR 0011). */
const FOR_RECEIVER = ['POST /invitasjon', 'POST /varsel', 'POST /lam', 'POST /leter', 'POST /klokka', 'POST /fodsler/hent']
/** The door's yes to the receiver. What is the receiver's asks for it too, so that no other way in to the same address opens it. */
export const isReceiver = (who: Who | undefined) => !!who && 'receiver' in who
/** The pages about who is in. A phone with only the farm's code gives a name first, also when it sees the barn without one. */
const WITH_NAME = ['/folk', '/folk/inviter', '/folk/pc', '/slipp-inn']
/** So does one who opens a lambing: each step says who logged it. */
const needsName = (path: string) => WITH_NAME.includes(path) || ['/lamming/', '/fodsler', '/fodsel/'].some((start) => path.startsWith(start))

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))
export const hashOf = (token: string) => digest(token).toString('hex')

/** 32 random bytes, as an access, an invitation and what a phone sends with its tap have. */
export const isToken = (text: unknown): text is string => typeof text === 'string' && /^[\w-]{43}$/.test(text)

const COOKIE = 'lammevakt'
/** Lets this device in, once the database has the token's hash. 400 days is the longest a browser keeps a cookie, so it is given again when a page is opened. */
export const keepToken = (token: string) => setCookie(COOKIE, token, { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
export const keptToken = () => {
  const token = getCookie(COOKIE)
  return isToken(token) ? token : undefined
}

const FARM_COOKIE = 'fjosopptakeren' // from when the farm's code opened the app
export const forgetFarm = () => deleteCookie(FARM_COOKIE, { path: '/' })
/** Set by the page when the name could not be stored: the pictures don't wait for it. */
const WITHOUT_NAME = 'uten-navn'

/** The farm's code, or null without one, when that way in is shut. */
function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length >= 10 && code.length <= 200) return code
  if (code) console.error('FARM_CODE must have 10 to 200 characters')
  return null
}

/** Whether a phone with only the farm's code is still let in. */
export const farmIsIn = () => farmCode() !== null

let made: { code: string; key: string; login: string } | undefined
/** What a phone let in with the farm's code keeps, or null without the code or the receiver's key. Slow to make, so neither can be guessed from it. */
function farmLogin() {
  const code = farmCode()
  const key = code && receiverKey()
  if (!code || !key) return null
  if (made?.code !== code || made.key !== key) made = { code, key, login: scryptSync(code, `${FARM_COOKIE} ${key}`, 32).toString('hex') }
  return made.login
}

/** `unknown`: neither the receiver nor the database could be asked, so nothing is known, and nobody is thrown out. */
type Judged = { state: 'in'; access: number } | { state: 'farm' | 'removed' | 'stranger' | 'unknown' }

/** Whether this device is let in. The receiver's yes is enough. Anything else from it, and the database decides (ADR 0010). */
export async function judge(): Promise<Judged> {
  const token = keptToken()
  if (!token) {
    // Only without an access: who is removed can't fall back on the farm's code.
    const kept = getCookie(FARM_COOKIE)
    const login = kept && farmLogin()
    return { state: login && same(kept, login) ? 'farm' : 'stranger' }
  }
  const hash = hashOf(token)
  const said = await findOnReceiver(hash).catch(() => 'silent' as const) // the log has why
  if (typeof said === 'number') return { state: 'in', access: said }
  try {
    const [found] = await read('Who is in is not read', 'select access.id, removed_at is not null as removed from access join person on person.id = person_id where hash = $1', [hash], 5_000)
    if (!found) return { state: 'stranger' }
    if (found.removed) return { state: 'removed' }
    if (said === null) await tellReceiver().catch(() => {}) // it is behind, and would send each question here
    return { state: 'in', access: found.id }
  } catch {
    return { state: 'unknown' }
  }
}

export const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })
const page = (status: number, html: string) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })

/** What to answer instead of the app, or who asks. Refused, a page leads on to `/inn`, and all else gets an empty answer. */
export async function door(request: Request, pathname: string, isData: boolean): Promise<Response | { who?: Who }> {
  if (OPEN.includes(`${request.method} ${pathname}`)) return {}
  const path = plain(pathname)
  if (FOR_RECEIVER.includes(`${request.method} ${path}`)) {
    const key = receiverKey()
    return key && same(request.headers.get('authorization') ?? '', `Bearer ${key}`) ? { who: { receiver: true } } : empty(401)
  }
  const isPage = !isData && !path.startsWith('/bilde/') && request.method === 'GET' && !!request.headers.get('accept')?.includes('text/html')
  const judged = await judge()
  switch (judged.state) {
    case 'in':
      if (isPage) keepToken(keptToken()!)
      return { who: { access: judged.access } }
    case 'farm':
      // What is open goes on. A page asks for a name first.
      return isPage && (!getCookie(WITHOUT_NAME) || needsName(path)) ? new Response(null, { status: 303, headers: { location: wayIn(path), 'cache-control': 'no-store' } }) : { who: { farm: true } }
    case 'unknown':
      return isPage ? page(503, noAnswerPage()) : empty(503)
    default:
      return isPage ? page(401, onwardsPage(path)) : empty(401)
  }
}
