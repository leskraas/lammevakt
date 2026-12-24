import { createServerFn } from '@tanstack/react-start'
import { lookAtPicture, mayLook } from './claude.server'
import { dropMark, storeMark } from './db.server'
import { numbers, type Numbers } from './numbers'
import { askCamera, farmCamera, toTime } from './receiver.server'
import { isTen } from './times'

export type Picture = { id: string; receivedAt: number }
/** The last picture before more than 10 minutes without any, and the first after, or null while it goes on. */
export type Gap = { from: number; to: number | null }

type Told = { id: string; receivedAt: string }

const toGap = ({ from, to }: { from: string; to: string | null }): Gap => ({ from: toTime(from), to: to === null ? null : toTime(to) })
const toPicture = ({ id, receivedAt }: Told): Picture => ({ id, receivedAt: toTime(receivedAt) })

/** The camera's newest picture, or null before the first, and what the receiver's own clock says now. `isFirst`: the camera never sent one before it. */
export type Newest = { picture: (Picture & { isFirst: boolean }) | null; now: number }

const askNewest = () =>
  askCamera('newest', async (answer): Promise<Newest> => {
    const { picture } = await answer.json()
    return { picture: picture && { ...toPicture(picture), isFirst: picture.isFirst === true }, now: toTime(answer.headers.get('date')) }
  })

export const newest = createServerFn().handler(askNewest)

/** How far the camera has come: the last time of each, or null when it has not happened since the receiver started. `reason` is the word in the receiver's log. `mayLook`: Claude may be asked about the farm's pictures. */
export type Reached = Newest & { loggedInAt: number | null; wrongPasswordAt: number | null; notStored: { at: number; reason: string } | null; mayLook: boolean }

/** The receiver's answer also holds the account's password, which goes no further than here. */
export const reached = createServerFn().handler(async (): Promise<Reached> => {
  const [seen, setup] = await Promise.all([askNewest(), askCamera('setup', async (answer) => {
    const { loggedInAt, wrongPasswordAt, notStored } = await answer.json()
    return {
      loggedInAt: loggedInAt && toTime(loggedInAt),
      wrongPasswordAt: wrongPasswordAt && toTime(wrongPasswordAt),
      notStored: notStored && { at: toTime(notStored.at), reason: String(notStored.reason) },
    }
  })])
  return { ...seen, ...setup, mayLook: mayLook() }
})

/** The sides of the picture where the pen can go on outside it. */
export const SIDES = ['left', 'right', 'near', 'far', 'none', 'unsure'] as const
/** What Claude sees: how many ewes, and on which side a part of the pen is outside the picture. */
export type Sight = { ewes: number | 'unsure'; outside: (typeof SIDES)[number] }

/** Asks Claude about one picture. A POST, since each costs the owner money. */
export const look = createServerFn({ method: 'POST' })
  .validator((id: string) => {
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Not a picture')
    return id
  })
  .handler(({ data }) => lookAtPicture(data))

/** The first picture in each ten minutes of the 24 hours up to `now`, by the receiver's clock, newest first. `before`: a picture came earlier than that. `gaps`: newest first, and the oldest can have begun earlier. */
export const day = createServerFn().handler((): Promise<{ now: number; before: boolean; pictures: Picture[]; gaps: Gap[] }> =>
  askCamera('day', async (answer) => {
    const { now, before, pictures, gaps } = await answer.json()
    return { now: toTime(now), before, pictures: pictures.map(toPicture), gaps: gaps.map(toGap) }
  }),
)

export type Ten = { now: number; pictures: Picture[]; before: Picture | null; after: Picture | null }

/** Every picture in ten minutes, such as 2027-04-07T00:20Z, in the order received. `before` and `after`: the pictures on each side, also across a gap, but none before the last 24 hours. */
export const tenMinutes = createServerFn()
  .validator((ten: string) => {
    if (!isTen(ten)) throw new Error('Not ten minutes')
    return ten
  })
  .handler(({ data }): Promise<Ten> =>
    askCamera(`ten-minutes/${data}`, async (answer) => {
      const { now, pictures, before, after } = await answer.json()
      return { now: toTime(now), pictures: pictures.map(toPicture), before: before ? toPicture(before) : null, after: after ? toPicture(after) : null }
    }),
  )

/** The numbers for the last 7 days, or null before the first picture. The pictures they are worked out from stay on the server. */
export const week = createServerFn().handler((): Promise<Numbers | null> =>
  askCamera('week', async (answer) => {
    const { now, first, pictures } = await answer.json()
    const stored = pictures.map(([at, bytes]: [string, number | null]) => ({ at: toTime(at), bytes }))
    return first && numbers(stored, toTime(first), toTime(now))
  }),
)

export const KINDS = ['helped', 'lamb'] as const
export type Kind = (typeof KINDS)[number]
/** As the database holds it. `at` is the moment it is about. */
export type Mark = { id: number; camera: string; kind: Kind; at: number; madeAt: number }

/** Stores a mark on the farm's camera, and gives it as the database holds it. The same kind and moment again is the same mark. */
export const saveMark = createServerFn({ method: 'POST' })
  .validator(({ kind, at }: { kind: Kind; at: number }) => {
    if (!KINDS.includes(kind) || !Number.isInteger(at) || at <= 0 || at >= Date.UTC(10_000, 0)) throw new Error('Not a mark')
    return { kind, at }
  })
  .handler(({ data }): Promise<Mark> => storeMark(farmCamera(), data.kind, data.at))

/** Takes back one mark on the farm's camera. One that is already gone counts as taken back. */
export const removeMark = createServerFn({ method: 'POST' })
  .validator((id: number) => {
    if (!Number.isInteger(id) || id < 1 || id >= 2 ** 31) throw new Error('Not a mark')
    return id
  })
  .handler(({ data }) => dropMark(farmCamera(), data))

export const pictureUrl = (id: string) => `/bilde/${id}`
