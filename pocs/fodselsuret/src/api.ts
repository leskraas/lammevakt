import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { finishLambing, ongoing, startLambing } from './db.server'
import { signedIn, signIn } from './farm.server'

export const NAME_LENGTH = 40

/** How long the page waits for an answer. */
export const inTime = () => ({ signal: AbortSignal.timeout(12_000) })

/** An error's text stays in the server's log: whatever is thrown here ends up in the page source or the answer. */
const keepErrors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    console.error(error)
    throw new Error('No answer')
  }
})

/** For everything that changes a lambing. */
const farmOnly = createMiddleware({ type: 'function' })
  .middleware([keepErrors])
  .server(({ next }) => {
    if (signedIn()) return next()
    setResponseStatus(401)
    throw new Error('Not signed in')
  })

/** The ongoing lambings, or null when this phone has not given the farm's code. */
export const list = createServerFn()
  .middleware([keepErrors])
  .handler(async () => (signedIn() ? ongoing() : null))

/** Signs this phone in when the code is the farm's. */
export const open = createServerFn({ method: 'POST' })
  .middleware([keepErrors])
  .validator((code: string) => {
    if (typeof code !== 'string' || code.length > 200) throw new Error('Expected a code of at most 200 characters')
    return code
  })
  .handler(async ({ data }) => signIn(data))

export const start = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator(({ key, name }: { key: string; name: string }) => {
    if (typeof key !== 'string' || key.length !== 36) throw new Error('Expected a UUID as key')
    if (typeof name !== 'string' || name.trim().length > NAME_LENGTH) throw new Error(`Expected a name of at most ${NAME_LENGTH} characters`)
    return { key, name: name.trim() }
  })
  .handler(async ({ data }) => {
    await startLambing(data.key, data.name)
    return ongoing()
  })

export const finish = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((id: number) => {
    if (!Number.isInteger(id)) throw new Error('Expected a lambing id')
    return id
  })
  .handler(async ({ data }) => {
    const at = await finishLambing(data)
    return { at, list: await ongoing() }
  })
