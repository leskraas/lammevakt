import { createFileRoute } from '@tanstack/react-router'
import { invite } from '../access.server'

/** The farm's first link, and the way back in when every phone is lost. Only the receiver's machine gets past the door here (ADR 0011). */
export const Route = createFileRoute('/invitasjon')({
  server: {
    handlers: {
      POST: async () => {
        try {
          return Response.json({ link: await invite() }, { headers: { 'cache-control': 'no-store' } })
        } catch {
          return new Response(null, { status: 503 }) // the log has why
        }
      },
    },
  },
})
