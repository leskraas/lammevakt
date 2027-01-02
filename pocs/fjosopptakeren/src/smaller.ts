import { LARGEST_PHOTO } from './help'

/** The side Claude reads best, and then ever smaller ones until the photo is small enough. */
const SIDES = [1_568, 1_200, 900]

/** The photo as a smaller JPEG, without where and when it was taken. It is only in the page's memory. Throws when it can't be opened as a picture. */
export async function smaller(photo: Blob): Promise<Blob> {
  const image = await createImageBitmap(photo)
  try {
    for (const side of SIDES) {
      const part = Math.min(1, side / Math.max(image.width, image.height))
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * part), height: Math.round(image.height * part) })
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8))
      if (made && made.size < LARGEST_PHOTO) return made
    }
  } finally {
    image.close()
  }
  throw new Error('The photo can’t be made small enough')
}
