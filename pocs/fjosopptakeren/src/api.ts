import { createServerFn } from '@tanstack/react-start'
import { askReceiver } from './receiver.server'

export type Picture = { id: string; receivedAt: number }

/** The camera's newest picture, or null before the first. */
export const newest = createServerFn().handler(async (): Promise<Picture | null> => {
  const { picture } = await askReceiver('newest', (answer) => answer.json())
  return picture && { id: picture.id, receivedAt: Date.parse(picture.receivedAt) }
})

export const pictureUrl = (id: string) => `/bilde/${id}`
