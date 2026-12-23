import { createFileRoute } from '@tanstack/react-router'
import { askReceiver } from '../receiver.server'

/** A picture's bytes. The receiver's key stays on the server. */
export const Route = createFileRoute('/bilde/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { body } = await askReceiver(`pictures/${encodeURIComponent(params.id)}`)
          // An id always means the same picture, so the phone never fetches it twice.
          return new Response(body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } })
        } catch {
          return new Response(null, { status: 502 })
        }
      },
    },
  },
})
