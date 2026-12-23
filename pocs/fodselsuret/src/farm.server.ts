import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'

const COOKIE = 'fodselsuret'

function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length < 10) throw new Error('FARM_CODE must be set, with at least 10 characters')
  return code
}

let made: { code: string; login: string } | undefined
/** What a phone let in keeps. Made from the code, so a new code signs every phone out, and slowly, so guessing the code from it takes long. */
function loginFor(code: string) {
  if (made?.code !== code) made = { code, login: scryptSync(code, COOKIE, 32).toString('hex') }
  return made.login
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

export function signIn(typed: string) {
  const code = farmCode()
  if (!same(typed.trim(), code)) return false
  // 400 days is the longest a browser keeps a cookie.
  setCookie(COOKIE, loginFor(code), { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
  return true
}

export const signedIn = () => same(getCookie(COOKIE) ?? '', loginFor(farmCode()))
