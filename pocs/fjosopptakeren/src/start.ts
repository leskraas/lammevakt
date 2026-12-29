import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { door } from './door.server'

/** In front of every address, so one that is added later is shut too. Only the files in `public/` and the built ones are outside. Who asks goes on as `context.who`, and is never taken from what they send. */
const doorFirst = createMiddleware().server(async ({ next, request, pathname, handlerType }) => {
  const found = await door(request, pathname, handlerType === 'serverFn')
  return found instanceof Response ? found : next({ context: { who: found.who } })
})

let left = -Infinity // when the page was last sent away

export const startInstance = createStart(() => ({
  requestMiddleware: [doorFirst, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
  serverFns: {
    /** Every page's questions go through here. Refused, the page is loaded again, and the door leads it on to `/inn`. Any other fault, such as a 503, is no refusal: the page stays. */
    async fetch(...asked) {
      const answer = await fetch(...asked)
      if (answer.status === 503) throw new Error('No answer')
      if (answer.status !== 401) return answer
      document.body.hidden = true // the barn is no longer for this phone, and the page would soon say that it gets no answer
      if (Date.now() - left > 30_000) { // it asks again before the other page is here, and must not start that over, unless it came to nothing
        left = Date.now()
        location.reload()
      }
      return new Promise<never>(() => {})
    },
  },
}))
