import { createServerFn } from '@tanstack/react-start'
import { askReceiver } from './receiver.server'
import { isTen } from './times'

export type Picture = { id: string; receivedAt: number }

type Told = { id: string; receivedAt: string }

function toTime(text: string | null | undefined) {
  const at = Date.parse(text ?? '')
  if (Number.isNaN(at)) throw new Error('The receiver’s answer lacks a time')
  return at
}
const toPicture = ({ id, receivedAt }: Told): Picture => ({ id, receivedAt: toTime(receivedAt) })

/** The camera's newest picture, or null before the first, and what the receiver's own clock says now. */
export const newest = createServerFn().handler((): Promise<{ picture: Picture | null; now: number }> =>
  askReceiver('newest', async (answer) => {
    const { picture } = await answer.json()
    return { picture: picture && toPicture(picture), now: toTime(answer.headers.get('date')) }
  }),
)

/** The first picture in each ten minutes of the 24 hours up to `now`, by the receiver's clock, newest first. `before`: a picture came earlier than that. */
export const day = createServerFn().handler((): Promise<{ now: number; before: boolean; pictures: Picture[] }> =>
  askReceiver('day', async (answer) => {
    const { now, before, pictures } = await answer.json()
    return { now: toTime(now), before, pictures: pictures.map(toPicture) }
  }),
)

/** Every picture in ten minutes, such as 2027-04-07T00:20Z, in the order received. */
export const tenMinutes = createServerFn()
  .validator((ten: string) => {
    if (!isTen(ten)) throw new Error('Not ten minutes')
    return ten
  })
  .handler(({ data }): Promise<{ now: number; pictures: Picture[] }> =>
    askReceiver(`ten-minutes/${data}`, async (answer) => {
      const { now, pictures } = await answer.json()
      return { now: toTime(now), pictures: pictures.map(toPicture) }
    }),
  )

export const pictureUrl = (id: string) => `/bilde/${id}`
