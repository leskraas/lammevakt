import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { door } from './door.server'

/** In front of every address, so one that is added later is shut too. Only the files in `public/` and the built ones are outside. */
const farmOnly = createMiddleware().server(async ({ next, request, pathname, handlerType }) => (await door(request, pathname, handlerType === 'serverFn')) ?? next())

export const startInstance = createStart(() => ({
  requestMiddleware: [farmOnly, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
}))
