import { createFileRoute } from '@tanstack/react-router'
import { lambAlertsAreOn, tellOfBlind, type Blind } from '../alerts.server'
import { bodyOf } from '../body.server'
import { empty, isReceiver } from '../door.server'
import { farmCamera } from '../receiver.server'

const toMoment = (text: unknown) => (typeof text === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(text) ? Date.parse(text) : NaN)
const WHY = ['no answer', 'unclear', 'limit']

/** When nobody could look, as `{"camera": "cam-1", "from": "…Z", "to": null, "why": "limit", "until": "…Z"}`, or null for anything else. */
function toBlind(body: Record<string, unknown> | null): (Blind & { camera: string }) | null {
  if (!body) return null
  const { camera, why } = body, from = toMoment(body.from), to = body.to === null ? null : toMoment(body.to), until = body.until === null ? null : toMoment(body.until)
  if (typeof camera !== 'string' || !WHY.includes(why as string) || Number.isNaN(from) || Number.isNaN(until) || (to !== null && !(to > from))) return null
  return { camera, from, to, why: why as Blind['why'], until }
}

const say = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** The receiver can't look for lambs, or can again (ADR 0012), and asks until `told` is true. With lamb alerts off nobody is told, and no database is asked. Only for the receiver (ADR 0011). */
export const Route = createFileRoute('/leter')({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!isReceiver(context.who)) return empty(401)
        const blind = toBlind(await bodyOf(request))
        if (!blind) return say(400, { error: 'not a time without looking' })
        if (blind.camera !== farmCamera()) return say(404, { error: 'unknown camera' })
        if (!lambAlertsAreOn()) return say(200, { told: false, quiet: true })
        const told = await tellOfBlind(blind).catch(() => false) // the log has why
        return say(told ? 200 : 503, { told })
      },
    },
  },
})
