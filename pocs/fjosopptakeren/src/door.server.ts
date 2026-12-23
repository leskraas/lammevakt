import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { codePage, type Says } from './CodePage.server'

const COOKIE = 'fjosopptakeren'

/** The farm's code, or null when the setting is wrong. Then only the log says why. */
function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length >= 10 && code.length <= 200) return code
  console.error('FARM_CODE must be set, with 10 to 200 characters')
  return null
}

let made: { code: string; login: string } | undefined
/** What a phone let in keeps. Made from the code, so a new code logs every phone out, and slowly, so the code can't be guessed from it. */
function loginFor(code: string) {
  if (made?.code !== code) made = { code, login: scryptSync(code, COOKIE, 32).toString('hex') }
  return made.login
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

/** The code in the form, or null when far more than a code was sent: a stranger must not be able to fill the memory. */
async function typedCode(request: Request) {
  const decoder = new TextDecoder()
  let form = ''
  for await (const part of request.body ?? []) {
    form += decoder.decode(part, { stream: true })
    if (form.length > 4_000) return null // 200 characters, percent-encoded, are at most 1 800
  }
  return new URLSearchParams(form).get('code')?.trim() ?? ''
}

const page = (says: Says) => new Response(codePage(says), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })

/** What to answer instead of the app, or nothing for a phone with the farm's login. A page gives the code page, and all else an empty answer. */
export async function door(request: Request, pathname: string, isData: boolean) {
  const code = farmCode()
  const letIn = code !== null && same(getCookie(COOKIE) ?? '', loginFor(code))
  const isPage = !isData && !pathname.startsWith('/bilde/')

  const form = request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (request.method === 'POST' && form && isPage) { // the only form is the code page's
    const typed = await typedCode(request)
    if (typed === null) return empty(413)
    const right = code !== null && same(typed, code)
    // 400 days is the longest a browser keeps a cookie.
    if (right) setCookie(COOKIE, loginFor(code), { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
    // To the same address, now asked for with a GET. A phone let in meanwhile, in another tab, goes there whatever it typed.
    if (right || letIn) return new Response(null, { status: 303, headers: { location: pathname + new URL(request.url).search } })
    return page({ state: code === null ? 'silent' : typed ? 'wrong' : 'new' }) // an empty field is no try
  }

  if (letIn) return
  if (!isPage || !request.headers.get('accept')?.includes('text/html')) return empty(401)
  return page({ state: code === null ? 'silent' : 'new' })
}
