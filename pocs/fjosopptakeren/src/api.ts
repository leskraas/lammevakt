import { createServerFn } from '@tanstack/react-start'
import { numbers, type Numbers } from './numbers'
import { askReceiver } from './receiver.server'

export type Picture = { id: string; receivedAt: number }

/** The camera's newest picture, or null before the first, and what the receiver's own clock says now. */
export const newest = createServerFn().handler((): Promise<{ picture: Picture | null; now: number }> =>
  askReceiver('newest', async (answer) => {
    const { picture } = await answer.json()
    const now = Date.parse(answer.headers.get('date') ?? '')
    if (Number.isNaN(now)) throw new Error('The receiver’s answer does not say what its clock is')
    return {
      picture: picture && { id: picture.id, receivedAt: Date.parse(picture.receivedAt) },
      now,
    }
  }),
)

/** The numbers for the last 7 days, or null before the first picture. The pictures they are worked out from stay on the server. */
export const week = createServerFn().handler((): Promise<Numbers | null> =>
  askReceiver('week', async (answer) => {
    const { now, first, pictures } = await answer.json()
    const stored = pictures.map(([at, bytes]: [string, number | null]) => ({ at: Date.parse(at), bytes }))
    return first && numbers(stored, Date.parse(first), Date.parse(now))
  }),
)

export const pictureUrl = (id: string) => `/bilde/${id}`
