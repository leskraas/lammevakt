import { createFileRoute } from '@tanstack/react-router'
import { invite } from '../access.server'
import { empty, isReceiver } from '../door.server'

/** The farm's first link, and the way back in when every phone is lost. Only for the receiver's machine (ADR 0011). */
export const Route = createFileRoute('/invitasjon')({
  server: {
    handlers: {
      POST: async ({ context }) => {
        if (!isReceiver(context.who)) return empty(401)
        try {
          return Response.json({ link: await invite() }, { headers: { 'cache-control': 'no-store' } })
        } catch {
          return new Response(null, { status: 503 }) // the log has why
        }
      },
    },
  },
})
