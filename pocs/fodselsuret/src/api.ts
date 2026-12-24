import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { type Actor, type Input, Refused, runAction } from './actions.server'
import { listAll } from './db.server'
import { signedIn, signIn } from './farm.server'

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

/** For everything that changes a lambing: says who acts, from how the caller got in. `runAction` checks the input. */
const farmOnly = createMiddleware({ type: 'function' })
  .middleware([keepErrors])
  .server(({ next }) => {
    if (signedIn()) return next({ context: { actor: 'farm' as const } })
    setResponseStatus(401)
    throw new Error('Not signed in')
  })

/**
 * Runs an action. A refusal is an answer too: its reason goes to the page as data, its text to the log.
 * `last` is the lambing's last step after a change, but none for a start. `finishedAt` is there when the lambing is finished, by this action or before it.
 */
async function change<Name extends Parameters<typeof runAction>[0]>(name: Name, actor: Actor, input: Input<Name>) {
  const { refused, last } = await runAction(name, actor, input).then(
    (last) => ({ refused: undefined, last }),
    (error) => {
      if (!(error instanceof Refused)) throw error
      console.error(error)
      return { refused: { last: error.last }, last: undefined }
    },
  )
  const end = last ?? refused?.last
  return { refused, last, finishedAt: end?.kind === 'finished' ? end.at : undefined, list: await listAll() }
}

/** The ongoing and the finished lambings, or null when this phone has not given the farm's code. */
export const list = createServerFn()
  .middleware([keepErrors])
  .handler(async () => (signedIn() ? listAll() : null))

/** Signs this phone in when the code is the farm's, and says how it went. */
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
  .handler(({ data, context }) => change('start', context.actor, data))

export const waterBag = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'water_bag'>) => input)
  .handler(({ data, context }) => change('water_bag', context.actor, data))

export const lamb = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'lamb'>) => input)
  .handler(({ data, context }) => change('lamb', context.actor, data))

export const finish = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'finish'>) => input)
  .handler(({ data, context }) => change('finish', context.actor, data))

export const undo = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'undo'>) => input)
  .handler(({ data, context }) => change('undo', context.actor, data))

export const setTime = createServerFn({ method: 'POST' })
  .middleware([farmOnly])
  .validator((input: Input<'set_time'>) => input)
  .handler(({ data, context }) => change('set_time', context.actor, data))
