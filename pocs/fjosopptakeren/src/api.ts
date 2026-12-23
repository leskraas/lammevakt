import { createServerFn } from '@tanstack/react-start'
import { numbers, type Numbers } from './numbers'
import { askReceiver } from './receiver.server'

export type Picture = { id: string; receivedAt: number }
/** The last picture before more than 10 minutes without any, and the first after, or null while it goes on. */
export type Gap = { from: number; to: number | null }

type Told = { id: string; receivedAt: string }

function toTime(text: string | null | undefined) {
  const at = Date.parse(text ?? '')
  if (Number.isNaN(at)) throw new Error('The receiver’s answer lacks a time')
  return at
}
const toGap = ({ from, to }: { from: string; to: string | null }): Gap => ({ from: toTime(from), to: to === null ? null : toTime(to) })
const toPicture = ({ id, receivedAt }: Told): Picture => ({ id, receivedAt: toTime(receivedAt) })

/** The camera's newest picture, or null before the first, and what the receiver's own clock says now. */
export const newest = createServerFn().handler((): Promise<{ picture: Picture | null; now: number }> =>
  askReceiver('newest', async (answer) => {
    const { picture } = await answer.json()
    return { picture: picture && toPicture(picture), now: toTime(answer.headers.get('date')) }
  }),
)

/** The first picture in each ten minutes of the 24 hours up to `now`, by the receiver's clock, newest first. `before`: a picture came earlier than that. `gaps`: newest first, and the oldest can have begun earlier. */
export const day = createServerFn().handler((): Promise<{ now: number; before: boolean; pictures: Picture[]; gaps: Gap[] }> =>
  askReceiver('day', async (answer) => {
    const { now, before, pictures, gaps } = await answer.json()
    return { now: toTime(now), before, pictures: pictures.map(toPicture), gaps: gaps.map(toGap) }
  }),
)

/** The numbers for the last 7 days, or null before the first picture. The pictures they are worked out from stay on the server. */
export const week = createServerFn().handler((): Promise<Numbers | null> =>
  askReceiver('week', async (answer) => {
    const { now, first, pictures } = await answer.json()
    const stored = pictures.map(([at, bytes]: [string, number | null]) => ({ at: toTime(at), bytes }))
    return first && numbers(stored, toTime(first), toTime(now))
  }),
)

export const pictureUrl = (id: string) => `/bilde/${id}`
