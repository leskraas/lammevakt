// Shows the alerts the app sends (src/alerts.server.ts), and opens Lammevakt from them. It keeps no page and answers no question.

self.addEventListener('install', () => self.skipWaiting()) // the one before it may show nothing
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => event.waitUntil(show(event.data)))

async function show(data) {
  let says = {}
  try {
    says = data.json() ?? {}
  } catch {} // whatever came, something must be shown, or the phone ends the subscription
  const { title = 'Lammevakt', body = 'Åpne Lammevakt og se fjøset.', tag = 'pictures', open, id } = says
  await self.registration.showNotification(title, { body, tag, renotify: true, lang: 'nb', icon: '/icon-192.png', data: { open } })
  if (!id) return
  // A test alert: «Varsler» says when it came.
  try {
    await (await caches.open('varsler')).put('/varsler/kom', Response.json({ id, at: Date.now() }))
    for (const page of await self.clients.matchAll()) page.postMessage('prøvevarsel')
  } catch {}
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(open(event.notification.data?.open))
})

async function open(path) {
  const url = new URL(typeof path === 'string' && /^\/(?!\/)/.test(path) ? path : '/', self.location.origin).href
  const [page] = await self.clients.matchAll({ type: 'window' })
  try {
    if (page) {
      await page.focus().catch(() => {})
      if (await page.navigate(url)) return
    }
  } catch {} // the page may be on its way out
  await self.clients.openWindow(url)
}
