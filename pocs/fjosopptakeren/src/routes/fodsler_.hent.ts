import { createFileRoute } from '@tanstack/react-router'
import { empty, isReceiver } from '../door.server'
import { canCopy, copyLambings } from '../fodselsuret.server'

const say = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** `sudo lammevakt-hent-fodsler` on the receiver's machine: copies Fødselsuret's lambings. Only for the receiver (ADR 0011). */
export const Route = createFileRoute('/fodsler_/hent')({
  server: {
    handlers: {
      POST: async ({ context }) => {
        if (!isReceiver(context.who)) return empty(401)
        if (!canCopy()) return say(409, { error: 'FODSELSURET_DATABASE_URL is not set' })
        return copyLambings().then((copied) => say(200, copied), () => say(503, { error: 'not copied' })) // the log has why
      },
    },
  },
})
