import { createFileRoute } from '@tanstack/react-router'
import { askReceiver } from '../receiver.server'

/** A picture's bytes. The receiver's key stays on the server. */
export const Route = createFileRoute('/bilde/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const bytes = await askReceiver(`pictures/${encodeURIComponent(params.id)}`, (answer) => answer.arrayBuffer())
          // An id always means the same picture, so the phone never fetches it twice.
          return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } })
        } catch {
          return new Response(null, { status: 502 })
        }
      },
    },
  },
})
