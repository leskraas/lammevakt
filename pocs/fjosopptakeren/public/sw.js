// Shows an alert as the app wrote it (src/alerts.server.ts), and opens its page when it is tapped. It knows no kinds of alert.

/** Holds the last alert that was shown for each tag, for the page to read (src/alerts.ts). */
const SHOWN = 'varsler'

addEventListener('install', () => skipWaiting()) // the one before may not show alerts
addEventListener('activate', (event) => event.waitUntil(clients.claim())) // else a tap can't move the page that is open

addEventListener('push', (event) => event.waitUntil(show(event.data.json())))
addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(go(event.notification.data))
})

const pages = () => clients.matchAll({ type: 'window', includeUncontrolled: true })

async function show({ title, body, tag, open, id, at }) {
  await registration.showNotification(title, { body, tag, renotify: true, timestamp: at, icon: '/icon-192.png', lang: 'nb', data: open })
  const shown = { id, at, shownAt: Date.now() }
  await (await caches.open(SHOWN)).put(`/${tag}`, Response.json(shown)).catch(() => {}) // a full phone has still shown it
  for (const page of await pages()) page.postMessage({ tag, ...shown })
}

async function go(path) {
  const all = await pages()
  const page = all.find(({ focused }) => focused) ?? all[0]
  if (!page) return clients.openWindow(path)
  await page.focus().catch(() => {}) // refused without a real tap, and the page must be opened all the same
  if (!(await goesItself(page, path))) await page.navigate(path).catch(() => clients.openWindow(path))
}

/** The open page is asked to go there (src/alerts.ts), since loading it again would lose the marks that wait. Its `url` says only what it was loaded with, not where it is. No answer in a second: it has no script to go with. */
const goesItself = (page, path) => new Promise((done) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => done(true)
  setTimeout(done, 1_000, false)
  page.postMessage({ open: path }, [port2])
})
