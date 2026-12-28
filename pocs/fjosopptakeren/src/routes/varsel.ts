import { createFileRoute } from '@tanstack/react-router'
import { tellPhones, toTold } from '../alerts.server'

const empty = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })

/** The receiver tells that pictures have stopped, or are back (ADR 0011). 200 only when every phone knows, else it asks again. The door lets only its key here. */
export const Route = createFileRoute('/varsel')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const said = (await request.text().catch(() => '')).slice(0, 1_000)
        let told
        try {
          told = toTold(JSON.parse(said))
        } catch { /* not ours */ }
        if (!told) return empty(400)
        try {
          const count = await tellPhones(told)
          return count === null ? empty(503) : Response.json({ told: count }, { headers: { 'cache-control': 'no-store' } })
        } catch {
          return empty(503) // the log says why
        }
      },
    },
  },
})
