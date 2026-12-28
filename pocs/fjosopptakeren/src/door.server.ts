import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { codePage, type Says } from './CodePage.server'
import { countTry, receiverKey } from './receiver.server'

const COOKIE = 'fjosopptakeren'

/** The farm's code, or null when the setting is wrong. Then only the log says why. */
function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length >= 10 && code.length <= 200) return code
  console.error('FARM_CODE must be set, with 10 to 200 characters')
  return null
}

let made: { code: string; key: string; login: string } | undefined
/**
 * What a phone let in keeps, or null without the receiver's key. Made from the code, so a new code logs every phone out,
 * from the key, so a stranger can't turn a guessed code into a login and try that instead, past the receiver's count, and
 * slowly, so neither can be guessed from it.
 */
function loginFor(code: string) {
  const key = receiverKey()
  if (!key) return null
  if (made?.code !== code || made.key !== key) made = { code, key, login: scryptSync(code, `${COOKIE} ${key}`, 32).toString('hex') }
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

const page = (says: Says, opened: Says) => new Response(codePage(says, opened), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })

/** What to answer instead of the app, or nothing for a phone with the farm's login. A page gives the code page, and all else an empty answer. */
export async function door(request: Request, pathname: string, isData: boolean) {
  if (request.method === 'GET' && pathname === '/inn') return // the way in: it holds nothing of the farm's
  const code = farmCode()
  const login = code && loginFor(code)
  const kept = getCookie(COOKIE)
  const letIn = !!login && same(kept ?? '', login)
  // Without a login to compare with, a setting is wrong, and nothing is known about what the phone has.
  const opened: Says = { state: !login ? 'silent' : kept ? 'changed' : 'new' }
  const isPage = !isData && !pathname.startsWith('/bilde/')

  const form = request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (request.method === 'POST' && form && isPage) { // the only form is the code page's
    const typed = await typedCode(request)
    if (typed === null) return empty(413)
    // To the same address, now asked for with a GET.
    const onwards = new Response(null, { status: 303, headers: { location: pathname + new URL(request.url).search } })
    if (letIn) return onwards // meanwhile, in another tab, so whatever it typed
    if (code === null || !typed) return page(opened, opened) // an empty field is no try
    const said = await countTry(same(typed, code)).catch((): Says => ({ state: 'silent' })) // the log has it
    if (said.state !== 'in') return page(said, opened)
    // 400 days is the longest a browser keeps a cookie. There is a login, since the receiver only answers «in» to its key.
    setCookie(COOKIE, login!, { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
    return onwards
  }

  if (letIn) return
  if (!isPage || !request.headers.get('accept')?.includes('text/html')) return empty(401)
  return page(opened, opened)
}
