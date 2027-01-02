import { createFileRoute } from '@tanstack/react-router'
import { runClock } from '../alarm.server'
import { empty, isReceiver } from '../door.server'

/** The receiver calls at the time it was given (ADR 0013), and again until `done` is true. Only for the receiver (ADR 0011). */
export const Route = createFileRoute('/klokka')({
  server: {
    handlers: {
      POST: async ({ context }) => {
        if (!isReceiver(context.who)) return empty(401)
        const done = await runClock().catch(() => false) // the log has why
        return Response.json({ done }, { headers: { 'cache-control': 'no-store' } })
      },
    },
  },
})
