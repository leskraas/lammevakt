import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { type Input, Refused, runAction } from './actions.server'
import { finishedAt, ongoing } from './db.server'
import { signedIn, signIn } from './farm.server'

/** How long the page waits for an answer. */
export const inTime = () => ({ signal: AbortSignal.timeout(12_000) })

const REFUSED = 'Refused'
/** Whether the server answered, and said no. */
export const wasRefused = (error: unknown) => error instanceof Error && error.message === REFUSED

/** An error's text stays in the server's log: whatever is thrown here ends up in the page source or the answer. */
const keepErrors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    console.error(error)
    throw new Error(error instanceof Refused ? REFUSED : 'No answer')
  }
})

/** For everything that changes a lambing: says who acts, from how the caller got in. `runAction` checks the input. */
const farmOnly = createMiddleware({ type: 'function' })
  .middleware([keepErrors])
  .server(({ next }) => {
    if (signedIn()) return next({ context: { actor: 'farm' as const } })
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
  .validator((input: Input<'start'>) => input)
  .handler(async ({ data, context }) => {
    await runAction('start', context.actor, data)
    return ongoing()
  })

export const waterBag = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'water_bag'>) => input)
  .handler(async ({ data, context }) => {
    await runAction('water_bag', context.actor, data)
    return ongoing()
  })

export const finish = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'finish'>) => input)
  .handler(async ({ data, context }) => {
    await runAction('finish', context.actor, data)
    const [at, list] = await Promise.all([finishedAt(data.id), ongoing()])
    return { at, list }
  })
