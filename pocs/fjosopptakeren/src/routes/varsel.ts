import { createFileRoute } from '@tanstack/react-router'
import { canTell, tellOfGap } from '../alerts.server'
import type { Gap } from '../api'
import { bodyOf } from '../body.server'
import { empty, isReceiver } from '../door.server'
import { farmCamera } from '../receiver.server'

const toMoment = (text: unknown) => (typeof text === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(text) ? Date.parse(text) : NaN)

/** The gap in the question, as `{"camera": "cam-1", "from": "2027-04-07T00:34:12.000Z", "to": null, "minutes": 10}`, or null for anything else. */
function toGap(body: Record<string, unknown> | null): (Gap & { camera: string; minutes: number }) | null {
  if (!body) return null
  const { camera, minutes } = body, from = toMoment(body.from), to = body.to === null ? null : toMoment(body.to)
  if (typeof camera !== 'string' || !Number.isInteger(minutes) || (minutes as number) < 1) return null
  if (Number.isNaN(from) || (to !== null && !(to > from))) return null
  return { camera, from, to, minutes: minutes as number }
}

const say = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** The receiver tells of a gap, or that it is over, and asks again until `told` is true. `{"check": true}` asks whether an alert could be sent, for the installer. Only for the receiver (ADR 0011). */
export const Route = createFileRoute('/varsel')({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!isReceiver(context.who)) return empty(401)
        const body = await bodyOf(request)
        if (body?.check === true) {
          const ready = await canTell().then(() => true, () => false) // the log has why
          return say(ready ? 200 : 503, { ready })
        }
        const gap = toGap(body)
        if (!gap) return say(400, { error: 'not a gap' })
        if (gap.camera !== farmCamera()) return say(404, { error: 'unknown camera' })
        const told = await tellOfGap(gap, gap.minutes).catch(() => false) // the log has why
        return say(told ? 200 : 503, { told })
      },
    },
  },
})
