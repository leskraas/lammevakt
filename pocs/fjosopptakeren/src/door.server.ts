import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { codePage, type Says } from './CodePage.server'

const COOKIE = 'fjosopptakeren'

function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length < 10 || code.length > 200) throw new Error('FARM_CODE must be set, with 10 to 200 characters')
  return code
}

let made: { code: string; login: string } | undefined
/** What a phone let in keeps. Made from the code, so a new code logs every phone out, and slowly, so the code can't be guessed from it. */
function loginFor(code: string) {
  if (made?.code !== code) made = { code, login: scryptSync(code, COOKIE, 32).toString('hex') }
  return made.login
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

/** Why this phone is not let in, or null when it is. */
function shutFor(login: string | undefined): Says | null {
  try {
    const right = loginFor(farmCode()) // first, so a wrong setting says so to a new phone too
    return login && same(login, right) ? null : { state: 'new' }
  } catch (error) {
    console.error(error)
    return { state: 'silent' }
  }
}

function tryCode(typed: string): Says | 'in' {
  try {
    const code = farmCode()
    if (!same(typed, code)) return { state: 'wrong' }
    // 400 days is the longest a browser keeps a cookie.
    setCookie(COOKIE, loginFor(code), { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
    return 'in'
  } catch (error) {
    console.error(error)
    return { state: 'silent' }
  }
}

const page = (html: string) => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })

/** What to answer instead of the app, or nothing for a phone with the farm's login. A page gives the code page, and all else an empty answer. */
export async function door(request: Request, pathname: string, isData: boolean) {
  const shut = shutFor(getCookie(COOKIE))
  const form = request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (request.method === 'POST' && form && !isData) {
    const typed = new URLSearchParams(await request.text()).get('code')?.trim()
    const said = typed ? tryCode(typed) : null // an empty field is no try
    // To the same address, now asked for with a GET.
    if (said === 'in') return new Response(null, { status: 303, headers: { location: pathname + new URL(request.url).search } })
    return page(codePage(said ?? shut ?? { state: 'new' }))
  }
  if (!shut) return
  if (isData || pathname.startsWith('/bilde/') || !request.headers.get('accept')?.includes('text/html')) {
    return new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } })
  }
  return page(codePage(shut))
}
