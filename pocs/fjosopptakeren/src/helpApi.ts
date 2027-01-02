import { createServerFn } from '@tanstack/react-start'
import { accessOf } from './access.server'
import { mayHelp } from './claude.server'
import { isPlace, canShow, LARGEST_PHOTO, LONGEST_QUESTION } from './help'
import { askAboutScreen, askForStep, askWhatHappened } from './help.server'

export type { Helped } from './help.server'

/** Whether there is anybody to ask: the owner has given a key. It asks neither the database nor the receiver. */
export const helpIsOn = createServerFn().handler(() => mayHelp())

/** A question in the farmer's own words. A POST, so they are in no address, and each costs the owner money. */
export const askHelp = createServerFn({ method: 'POST' })
  .validator(({ place, words }: { place: string; words: string }) => {
    const said = typeof words === 'string' ? words.trim() : ''
    if (!isPlace(place) || !said || said.length > LONGEST_QUESTION) throw new Error('Not a question')
    return { place, said }
  })
  .handler(({ data: { place, said } }) => askForStep(place, said))

/** What has happened in the barn, in the farmer's own words. */
export const tellWhat = createServerFn({ method: 'POST' })
  .validator((words: string) => {
    const said = typeof words === 'string' ? words.trim() : ''
    if (!said || said.length > LONGEST_QUESTION) throw new Error('Not words')
    return said
  })
  .handler(({ data, context }) => {
    accessOf(context.who) // only somebody with a name can log anything
    return askWhatHappened(data)
  })

/** A photo of a screen, as a form with `place` and `photo`. */
export const askScreen = createServerFn({ method: 'POST' })
  .validator(async (form: FormData) => {
    const place = form instanceof FormData && form.get('place'), photo = form instanceof FormData && form.get('photo')
    if (!isPlace(place) || !canShow(place) || !(photo instanceof Blob) || photo.size > LARGEST_PHOTO) throw new Error('Not a photo')
    const bytes = await photo.arrayBuffer(), [a, b, c] = new Uint8Array(bytes)
    if (a !== 0xff || b !== 0xd8 || c !== 0xff) throw new Error('Not a photo')
    return { place, bytes }
  })
  .handler(({ data: { place, bytes } }) => askAboutScreen(place, bytes))
