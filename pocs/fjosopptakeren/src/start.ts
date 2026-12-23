import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { door } from './door.server'

/** In front of every address, so one that is added later is shut too. Only the files in `public/` and the built ones are outside. */
const farmOnly = createMiddleware().server(async ({ next, request, pathname, handlerType }) => (await door(request, pathname, handlerType === 'serverFn')) ?? next())

let left = -Infinity // when the page was last sent away

export const startInstance = createStart(() => ({
  requestMiddleware: [farmOnly, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
  serverFns: {
    /** Every page's questions go through here. Refused, the page is loaded again, and the server has the code page at the same address. */
    async fetch(...asked) {
      const answer = await fetch(...asked)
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
