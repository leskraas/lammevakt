import { createFileRoute } from '@tanstack/react-router'
import { answered, join, knock, NO_ANSWER, whatIsSeen } from '../access.server'

/** What the invitation page asks. The door names each of these, and opens no other. */
const ASKED: Record<string, (body: Record<string, unknown>) => Promise<object>> = { hvem: whatIsSeen, 'bli-med': join, bank: knock, svar: answered }
const LONGEST = 1_000

const say = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** The JSON object in the question, or null for anything else, or for far more: a stranger must not be able to fill the memory. */
async function bodyOf(request: Request) {
  const decoder = new TextDecoder()
  let text = ''
  for await (const part of request.body ?? []) {
    text += decoder.decode(part, { stream: true })
    if (text.length > LONGEST) return null
  }
  try {
    const body = JSON.parse(text)
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}

/** Another site can't ask with this device's cookie. */
function isOurs(request: Request) {
  const origin = request.headers.get('origin') ?? ''
  return URL.canParse(origin) && new URL(origin).host === request.headers.get('host') && !!request.headers.get('content-type')?.startsWith('application/json')
}

export const Route = createFileRoute('/inn_/$ask')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!isOurs(request)) return say(403, {})
        const body = await bodyOf(request)
        if (!body) return say(400, {})
        try {
          return say(200, await ASKED[params.ask](body))
        } catch (error) {
          const { message } = error as Error
          if (message.startsWith('Not a ')) return say(400, {})
          return say(message === NO_ANSWER ? 503 : 500, {}) // the log has why
        }
      },
    },
  },
})
