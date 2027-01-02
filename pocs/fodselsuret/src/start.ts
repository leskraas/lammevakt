import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

let isTold = false
/** Lammevakt's own address, once the births have moved there, or null while they are here. A setting that is wrong shuts nothing, and only the log says so. */
function movedTo() {
  const given = (process.env.MOVED_TO ?? '').trim()
  if (!given) return null
  const url = URL.parse(given)
  if (url?.protocol === 'https:' || (url?.protocol === 'http:' && url.hostname === '127.0.0.1')) return url.origin
  if (!isTold) console.error('MOVED_TO must be Lammevakt’s address, such as https://lammevakt.example.no')
  isTold = true
  return null
}

/** In front of every address. Shut, a page leads on to «Fødsler» in Lammevakt, for as long as the setting is there, and all else is gone: no tap is stored here any more. */
const shutFirst = createMiddleware().server(({ next, request, handlerType }) => {
  const to = movedTo()
  if (!to) return next()
  const headers = { 'cache-control': 'no-store' }
  return handlerType !== 'serverFn' && ['GET', 'HEAD'].includes(request.method)
    ? new Response(null, { status: 307, headers: { ...headers, location: `${to}/fodsler` } })
    : new Response(null, { status: 410, headers })
})

export const startInstance = createStart(() => ({
  requestMiddleware: [shutFirst, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
}))
