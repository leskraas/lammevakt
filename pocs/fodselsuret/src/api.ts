import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { signedIn, signIn } from './farm.server'

/** An error's text stays in the server's log: whatever is thrown here ends up in the page source or the answer. */
const keepErrors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
})

/** The ongoing lambings, or null when this phone has not given the farm's code. Always empty until one can be started. */
export const list = createServerFn()
  .middleware([keepErrors])
  .handler(async (): Promise<[] | null> => (signedIn() ? [] : null))

/** Signs this phone in when the code is the farm's. */
export const open = createServerFn({ method: 'POST' })
  .middleware([keepErrors])
  .validator((code: string) => {
    if (typeof code !== 'string' || code.length > 200) throw new Error('Expected a code of at most 200 characters')
    return code.trim()
  })
  .handler(async ({ data }) => signIn(data))
