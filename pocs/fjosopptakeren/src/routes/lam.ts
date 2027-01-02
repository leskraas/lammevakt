import { createFileRoute } from '@tanstack/react-router'
import { lambSeen, type Sighting } from '../actions.server'
import { bodyOf } from '../body.server'
import { empty, isReceiver } from '../door.server'
import { farmCamera } from '../receiver.server'

const toMoment = (text: unknown) => (typeof text === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(text) ? Date.parse(text) : NaN)
const isPicture = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)

/** What the receiver found, as `{"camera": "cam-1", "key": "…", "lambs": 1, "from": "…Z", "at": "…Z", "pictureBefore": "…", "picture": "…"}`, or null for anything else. */
function toSighting(body: Record<string, unknown> | null): (Sighting & { camera: string }) | null {
  if (!body) return null
  const { camera, key, lambs, picture, pictureBefore } = body, from = toMoment(body.from), at = toMoment(body.at)
  if (typeof camera !== 'string' || typeof key !== 'string' || !/^[\da-f-]{36}$/.test(key) || !(at > from)) return null
  if (!Number.isInteger(lambs) || (lambs as number) < 1 || (lambs as number) > 12 || !isPicture(picture) || !isPicture(pictureBefore)) return null
  return { camera, key, lambs: lambs as number, from, at, picture, pictureBefore }
}

const say = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** The receiver has found a new lamb (ADR 0012), and asks again until `told` is true. Only for the receiver (ADR 0011). */
export const Route = createFileRoute('/lam')({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!isReceiver(context.who)) return empty(401)
        const sighting = toSighting(await bodyOf(request))
        if (!sighting) return say(400, { error: 'not a lamb' })
        if (sighting.camera !== farmCamera()) return say(404, { error: 'unknown camera' })
        const told = await lambSeen(sighting).catch(() => false) // the log has why
        return say(told ? 200 : 503, { told })
      },
    },
  },
})
