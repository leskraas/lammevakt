import { readFileSync } from 'node:fs'

const PICTURES = [readFileSync(new URL('ewe.jpg', import.meta.url)), readFileSync(new URL('lamb.jpg', import.meta.url))]
/** A drawn picture. How many lambs are in it stands in a comment in the JPEG, for the stand-in for Claude. */
export function picture(lambs: number) {
  const drawn = PICTURES[lambs], comment = Buffer.from(`lambs=${lambs}`)
  const head = Buffer.from([0xff, 0xfe, 0, comment.length + 2])
  return Buffer.concat([drawn.subarray(0, 2), head, comment, drawn.subarray(2)])
}
