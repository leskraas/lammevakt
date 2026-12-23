import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { codePage, type Says } from './CodePage.server'
import { askReceiver } from './receiver.server'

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

type Counted = { answer: 'in' | 'wrong' } | { answer: 'refused'; until: string }

/** The receiver counts the tries for the whole farm. It hears only whether the code was right, never the code. */
async function count(right: boolean): Promise<Says | 'in'> {
  try {
    const counted: Counted = await askReceiver(right ? '/code/right' : '/code/wrong', (answer) => answer.json(), 'POST')
    if (counted.answer === 'refused') return { state: 'refused', until: Date.parse(counted.until) }
    if (counted.answer === 'wrong') return { state: 'wrong' }
    if (right && counted.answer === 'in') return 'in'
    throw new Error('The receiver’s answer makes no sense')
  } catch {
    return { state: 'silent' }
  }
}

const page = (says: Says, opened: Says) => new Response(codePage(says, opened), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })

/** What to answer instead of the app, or nothing for a phone with the farm's login. A page gives the code page, and all else an empty answer. */
export async function door(request: Request, pathname: string, isData: boolean) {
  const code = farmCode()
  const letIn = code !== null && same(getCookie(COOKIE) ?? '', loginFor(code))
  const opened: Says = { state: code === null ? 'silent' : 'new' }
  const isPage = !isData && !pathname.startsWith('/bilde/')

  const form = request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (request.method === 'POST' && form && isPage) { // the only form is the code page's
    const typed = await typedCode(request)
    if (typed === null) return empty(413)
    // To the same address, now asked for with a GET.
    const onwards = new Response(null, { status: 303, headers: { location: pathname + new URL(request.url).search } })
    if (letIn) return onwards // meanwhile, in another tab, so whatever it typed
    if (code === null || !typed) return page(opened, opened) // an empty field is no try
    const said = await count(same(typed, code))
    if (said !== 'in') return page(said, opened)
    // 400 days is the longest a browser keeps a cookie.
    setCookie(COOKIE, loginFor(code), { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
    return onwards
  }

  if (letIn) return
  if (!isPage || !request.headers.get('accept')?.includes('text/html')) return empty(401)
  return page(opened, opened)
}
