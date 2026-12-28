import { createFileRoute } from '@tanstack/react-router'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import type { Questions } from '../access'
import { answerKnock, invitedBy, isFromOurPage, isToken, join, knock, knockOf, lookAtKnock, toName, type Device } from '../access.server'
import { keepAccess, whoAsks } from '../door.server'

/** What a device that waits holds. It becomes its access with the yes, and opens nothing before. */
const KNOCK = 'lammevakt-bank'
const keepKnock = (token: string) => setCookie(KNOCK, token, { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'strict', path: '/inn', maxAge: token ? 600 : 0 })

const DEVICES: Device[] = ['pc', 'phone', 'home']
const MOST = 2_000 // characters. A stranger must not be able to fill the memory

/** What was sent, or null when it is no small object. */
async function readAsked(request: Request): Promise<Record<string, unknown> | null> {
  const decoder = new TextDecoder()
  let text = ''
  for await (const part of request.body ?? []) {
    text += decoder.decode(part, { stream: true })
    if (text.length > MOST) return null
  }
  try {
    const asked = JSON.parse(text)
    return asked && typeof asked === 'object' && !Array.isArray(asked) ? asked : null
  } catch {
    return null
  }
}

type Answers = { [What in keyof Questions]: (asked: Record<string, unknown>) => Promise<Questions[What]['gets'] | number> }

/** The page's questions. Each gives its answer, or the status that says why not. */
const ANSWERS: Answers = {
  async hvem({ token }) {
    const who = await whoAsks()
    if (who === 'silent') return 503
    if (typeof who === 'object') return { state: who.is === 'farm' ? 'farm' : 'in' }
    const by = token === undefined ? undefined : await invitedBy(token)
    if (by !== undefined) return { state: 'invited', by } // also for somebody who was removed
    return { state: who === 'removed' ? 'removed' : token === undefined ? 'stranger' : 'used' }
  },

  async 'bli-med'({ token, name: typed, tap }) {
    const name = toName(typed)
    if (!name || !isToken(tap)) return 400
    const who = await whoAsks()
    if (who === 'silent') return 503
    if (typeof who === 'object' && who.is === 'person') return { state: 'in' } // it has a name, and uses no invitation up
    if (typeof who !== 'object' && !isToken(token)) return 401
    const access = await join(name, tap, typeof who === 'object' ? 'farm' : { invitation: token as string })
    if (!access) return { state: 'used' }
    keepAccess(access)
    return { state: 'in' }
  },

  async bank({ device, again }) {
    if (!DEVICES.includes(device as Device)) return 400
    const mine = getCookie(KNOCK)
    const known = mine && again !== true ? await knockOf(mine) : null
    if (known?.state === 'yes') {
      keepAccess(mine!)
      keepKnock('')
      return { state: 'in' }
    }
    if (known?.state === 'no') {
      keepKnock('')
      return { state: 'no' }
    }
    if (known?.state === 'waiting' || known?.state === 'seen') return { ...known, state: known.state }
    const made = await knock(device as Device, mine)
    if (!made) return { state: 'full' }
    const { token, ...shown } = made
    keepKnock(token)
    return { ...shown, state: 'waiting' }
  },

  async svar({ id, answer }) {
    const who = await whoAsks()
    if (who === 'silent') return 503
    if (typeof who !== 'object' || who.is !== 'person') return 401
    if (id !== undefined && (typeof id !== 'string' || !/^[\w-]{22}$/.test(id))) return 400
    if (answer === undefined) return { knock: await lookAtKnock(id) }
    if (!id || (answer !== 'yes' && answer !== 'no')) return 400
    return { stored: await answerKnock(id, answer === 'yes', who.hash) }
  },
}

/** The questions of `/inn` and `/slipp-inn`, open to strangers by their exact names in the door. Each looks at who asks for itself. */
export const Route = createFileRoute('/inn_/$ask')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const headers = { 'cache-control': 'no-store' }
        if (!isFromOurPage()) return new Response(null, { status: 403, headers })
        const asked = await readAsked(request)
        if (!asked) return new Response(null, { status: 400, headers })
        if (!Object.hasOwn(ANSWERS, params.ask)) return new Response(null, { status: 404, headers })
        try {
          const said = await ANSWERS[params.ask as keyof Questions](asked)
          return typeof said === 'number' ? new Response(null, { status: said, headers }) : Response.json(said, { headers })
        } catch {
          return new Response(null, { status: 503, headers }) // the log has it
        }
      },
    },
  },
})
