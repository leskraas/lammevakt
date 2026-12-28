import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { hashOf, standingOf, type Who } from './access.server'
import { receiverKey } from './receiver.server'
import css from './styles.css?url'

/** What this phone or PC has of its own. */
const ACCESS = 'lammevakt'
/** The farm's old login. It keeps a phone in until it has a name, and is made for nobody new. */
const FARM = 'fjosopptakeren'
/** The farmer went on without a name, since it could not be stored. It opens nothing: the page only stops asking for a while. */
const LATER = 'lammevakt-senere'

/** What a stranger may ask, exactly: the invitation page and its own questions. Each of those judges for itself. */
const OPEN = ['GET /inn', 'POST /inn/hvem', 'POST /inn/bli-med', 'POST /inn/bank', 'POST /inn/svar']
/** What the receiver may ask, with the key the two share (ADR 0011). No phone opens these, and the key opens nothing else. */
const FOR_RECEIVER = ['POST /invitasjon', 'POST /varsel']

/** The farm's code, or null without one: then the old way in is shut, as it will be for good. */
function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length >= 10 && code.length <= 200) return code
  if (code) console.error('FARM_CODE must have 10 to 200 characters')
  return null
}

let made: { code: string; key: string; login: string } | undefined
/** What the app before this one gave a phone that typed the code. Made slowly, from the code and the receiver's key, so it can't be guessed. */
function farmLogin(code: string, key: string) {
  if (made?.code !== code || made.key !== key) made = { code, key, login: scryptSync(code, `${FARM} ${key}`, 32).toString('hex') }
  return made.login
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

/** Who this phone or PC is, or why it is nobody: `silent` is that we can't know now. */
export async function whoAsks(): Promise<Who | 'stranger' | 'removed' | 'silent'> {
  const token = getCookie(ACCESS)
  const standing = token ? await standingOf(token) : 'unknown'
  if (standing === 'in') return { is: 'person', hash: hashOf(token!) }
  if (standing !== 'unknown') return standing // somebody removed is out, also with the farm's login
  const login = getCookie(FARM)
  const code = login && farmCode()
  if (!code) return 'stranger'
  const key = receiverKey()
  if (!key) return 'silent' // a setting is wrong, so nothing is known about the login
  return same(login, farmLogin(code, key)) ? { is: 'farm' } : 'stranger'
}

const kept = { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/' } as const

/** Gives the phone its access, for 400 days: the longest a browser keeps a cookie. */
export function keepAccess(token: string) {
  setCookie(ACCESS, token, { ...kept, maxAge: 400 * 86_400 })
  if (getCookie(FARM)) setCookie(FARM, '', { ...kept, maxAge: 0 }) // else «Fjern» would leave a way in
}

const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })
const page = (status: number, head: string, body = '') =>
  new Response(`<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Lammevakt</title>${head}</head><body>${body}</body></html>`, {
    status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  })

/** Goes on to the invitation page, which says how to get in. */
const toWayIn = () => page(401, '<meta name="theme-color" content="#0b0e10"><style>html{background:#0b0e10}</style><meta http-equiv="refresh" content="0;url=/inn">')
const noContact = () =>
  page(503, `<link rel="stylesheet" href="${css}">`, `<div class="lv-app"><div class="lv-page"><header class="lv-head"><h1 class="lv-h1">Lammevakt</h1></header>
    <main class="lv-main-part"><div class="lv-body" style="justify-content:center;text-align:center"><h2 class="lv-say">Får ikke kontakt med Lammevakt.</h2></div></main>
    <div class="lv-foot"><a class="lv-btn" style="color:var(--text)" href="">Prøv igjen</a></div></div></div>`)

/**
 * Stands in front of every address: an answer instead of the app, or who asks, or nobody for what is open.
 * A 401 only when we know that this is nobody who may come in: the open page throws the farmer out on that alone.
 */
export async function door(request: Request, pathname: string, isData: boolean): Promise<{ answer: Response } | { who: Who | undefined }> {
  const asked = `${request.method} ${pathname}`
  if (OPEN.includes(asked)) return { who: undefined }
  if (FOR_RECEIVER.includes(asked)) {
    const key = receiverKey()
    return key && same(request.headers.get('authorization') ?? '', `Bearer ${key}`) ? { who: { is: 'receiver' } } : { answer: empty(401) }
  }

  const who = await whoAsks()
  const isPage = !isData && !pathname.startsWith('/bilde/') && request.method === 'GET' && !!request.headers.get('accept')?.includes('text/html')
  if (who === 'silent') return { answer: isPage ? noContact() : empty(503) }
  if (typeof who === 'string') return { answer: isPage ? toWayIn() : empty(401) }
  if (isPage && who.is === 'person') keepAccess(getCookie(ACCESS)!) // for 400 days more
  if (isPage && who.is === 'farm' && !getCookie(LATER)) return { answer: new Response(null, { status: 303, headers: { location: '/inn', 'cache-control': 'no-store' } }) }
  return { who }
}
