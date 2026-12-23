import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { door } from './door.server'

/** In front of every address, so one that is added later is shut too. Only the files in `public/` and the built ones are outside. */
const farmOnly = createMiddleware().server(async ({ next, request, pathname, handlerType }) => (await door(request, pathname, handlerType === 'serverFn')) ?? next())

let leaving = false

export const startInstance = createStart(() => ({
  requestMiddleware: [farmOnly, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
  serverFns: {
    /** Every page's questions go through here. Refused, the page is loaded again, and the server has the code page at the same address. */
    async fetch(...asked) {
      const answer = await fetch(...asked)
      if (answer.status !== 401) return answer
      if (!leaving) location.reload()
      leaving = true // the page may ask again before the other is here, and must not start it over
      return new Promise<never>(() => {}) // no answer to the page, or it would say that it gets none
    },
  },
}))
