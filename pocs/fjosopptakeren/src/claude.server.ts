import { SIDES, type Sight } from './api'
import { askCamera } from './receiver.server'

/** The cheapest model that can see pictures: pocs/nytt-lam/picture-test/picture_test/claude.py has the prices. */
const MODEL = 'claude-haiku-5-5'
const CLAUDE_PATIENCE = 10_000

const QUESTION = `This is a picture from a camera in a sheep barn. Answer two things about it.

- ewes: how many ewes (adult female sheep) can you see? Do not count lambs. 0 means that there is no ewe in the picture. Answer "unsure" when you can't tell, or when they stand so close that you would have to guess the number.
- outside: is a part of the pen outside the picture? Answer with the side of the picture where the pen goes on: "left", "right", "near" (the bottom edge) or "far" (the top edge). With more than one, the side where most is missing. "none" means that the whole pen is in the picture. Answer "unsure" when you can't tell.`

/** The API holds the answer to this form, so nothing is read out of free text. */
const FORM = {
  type: 'object',
  properties: { ewes: { anyOf: [{ type: 'integer' }, { type: 'string', enum: ['unsure'] }] }, outside: { type: 'string', enum: SIDES } },
  required: ['ewes', 'outside'],
  additionalProperties: false,
}

/** The key, or null when no picture may be sent. `missing`: what the owner has not set, without its value. */
function settings() {
  const { ANTHROPIC_API_KEY = '', CLAUDE_SEES_BARN = '' } = process.env
  const key = ANTHROPIC_API_KEY.trim()
  const missing: string[] = []
  if (!/^[!-~]+$/.test(key)) missing.push('ANTHROPIC_API_KEY is not set to a key') // fetch would repeat one with other signs in its error
  if (CLAUDE_SEES_BARN.trim() !== 'yes') missing.push('CLAUDE_SEES_BARN is not «yes»')
  return { key: missing.length ? null : key, missing }
}

/** The owner has given a key, and said yes to pictures from the farm. */
export const mayLook = () => settings().key !== null

/** What Claude sees in one of the farm's pictures, or null without an answer in the form asked for. Then only the log says why, without the key, the picture or the answer. */
export async function lookAtPicture(id: string): Promise<Sight | null> {
  const { key, missing } = settings()
  if (!key) {
    console.error('Claude is not asked:', missing.join(', and '))
    return null
  }
  try {
    const picture = await askCamera(`pictures/${id}`, (answer) => answer.arrayBuffer())
    // Only a test sets CLAUDE_STAND_IN. Not ANTHROPIC_BASE_URL, which a developer's machine can have for other programs.
    const answer = await fetch(new URL('/v1/messages', process.env.CLAUDE_STAND_IN || 'https://api.anthropic.com'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2_000, // it thinks first, and that counts too
        output_config: { effort: 'low', format: { type: 'json_schema', schema: FORM } },
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(picture).toString('base64') } },
          { type: 'text', text: QUESTION },
        ] }],
      }),
      signal: AbortSignal.timeout(CLAUDE_PATIENCE), // the body too
    })
    if (!answer.ok) throw new Error(`error ${answer.status}`)
    return toSight(await answer.json())
  } catch (error) {
    const { name, message, cause } = error as Error & { cause?: { code?: string } }
    // JSON.parse quotes what it could not read.
    console.error('No answer from Claude:', name === 'Error' ? message : name, cause?.code ?? '')
    return null
  }
}

function toSight(message: any): Sight {
  if (message?.stop_reason !== 'end_turn') throw new Error('it stopped before the end')
  const text = message.content?.findLast?.((block: any) => block?.type === 'text')?.text
  const { ewes, outside } = JSON.parse(text) ?? {}
  if ((ewes !== 'unsure' && !(Number.isInteger(ewes) && ewes >= 0)) || !SIDES.includes(outside)) throw new Error('not in the form asked for')
  return { ewes, outside }
}
