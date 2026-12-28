import { createFileRoute } from '@tanstack/react-router'
import { linkTo, newInvitation } from '../access.server'

/** Makes an invitation for the command on the receiver's machine. The door lets only the receiver's key here. */
export const Route = createFileRoute('/invitasjon')({
  server: {
    handlers: {
      POST: async () => {
        try {
          return Response.json({ link: linkTo('/inn', await newInvitation()) }, { headers: { 'cache-control': 'no-store' } })
        } catch {
          return new Response(null, { status: 503 })
        }
      },
    },
  },
})
