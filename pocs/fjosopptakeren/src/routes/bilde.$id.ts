import { createFileRoute } from '@tanstack/react-router'
import { askReceiver } from '../receiver.server'

/** A picture's bytes. The receiver's key stays on the server. */
export const Route = createFileRoute('/bilde/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const bytes = await askReceiver(`pictures/${encodeURIComponent(params.id)}`, (answer) => answer.arrayBuffer())
          // Pictures are personal data, so the phone keeps none that could be opened after its login is gone. Each fetch()
          // therefore downloads again: a page that fetches a picture ahead must hold it itself, as useNewest.ts does with a blob.
          return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } })
        } catch {
          return new Response(null, { status: 502 })
        }
      },
    },
  },
})
