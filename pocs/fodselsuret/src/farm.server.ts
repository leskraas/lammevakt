import { createHash, scryptSync, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { databaseAddress } from './db.server'
import { countTry, type Said } from './tries.server'

const COOKIE = 'fodselsuret'

function farmCode() {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length < 10) throw new Error('FARM_CODE must be set, with at least 10 characters')
  return code
}

let made: { code: string; address: string; login: string } | undefined
/**
 * What a phone let in keeps. Made from the code, so a new code signs every phone out, from the database's address, which has
 * its password, so a stranger can't turn a guessed code into a login and try that instead, past the count, and slowly, so
 * neither can be guessed fast from it. Without an address it throws.
 */
function loginFor(code: string) {
  const address = databaseAddress()
  if (made?.code !== code || made.address !== address) made = { code, address, login: scryptSync(code, `${COOKIE} ${address}`, 32).toString('hex') }
  return made.login
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

/** Signs the phone in with the right code, unless too many wrong ones were tried. Without an answer from the count it throws. */
export async function signIn(typed: string): Promise<Said> {
  const code = farmCode()
  const said = await countTry(same(typed.trim(), code))
  if (said.state !== 'in') return said
  // 400 days is the longest a browser keeps a cookie.
  setCookie(COOKIE, loginFor(code), { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
  return said
}

export const signedIn = () => same(getCookie(COOKIE) ?? '', loginFor(farmCode()))
