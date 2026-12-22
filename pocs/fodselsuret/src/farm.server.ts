import { createHmac, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie } from '@tanstack/react-start/server'

// The session is a key made from the farm's code, so a new code signs every phone out.
const COOKIE = 'fodselsuret'

const keyFor = (code: string) => createHmac('sha256', code).update('fodselsuret').digest('hex')

function isFarmKey(key: string) {
  const code = (process.env.FARM_CODE ?? '').trim()
  if (code.length < 10) throw new Error('FARM_CODE must be set, with at least 10 characters')
  const given = Buffer.from(key)
  const farmKey = Buffer.from(keyFor(code))
  return given.length === farmKey.length && timingSafeEqual(given, farmKey)
}

export function signIn(code: string) {
  const key = keyFor(code.trim())
  if (!isFarmKey(key)) return false
  // 400 days is the longest a browser keeps a cookie.
  setCookie(COOKIE, key, { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: 400 * 86_400 })
  return true
}

export const signedIn = () => isFarmKey(getCookie(COOKIE) ?? '')
