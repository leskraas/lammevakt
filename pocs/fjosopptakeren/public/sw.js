// Shows an alert as the app wrote it (src/alerts.server.ts), and opens its page when it is tapped. It knows no kinds of alert.

/** Holds the last alert that was shown for each tag, for the page to read (src/alerts.ts). */
const SHOWN = 'varsler'

addEventListener('install', () => skipWaiting()) // the one before may not show alerts
addEventListener('activate', (event) => event.waitUntil(clients.claim())) // else a tap can't move the page that is open

addEventListener('push', (event) => event.waitUntil(show(read(event.data))))
addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(go(event.notification.data))
})

/** The alert, or one that is right whatever came: a push that shows nothing can lose the phone its alerts. */
function read(data) {
  try {
    const alert = data.json()
    if (alert.title) return alert
  } catch {}
  return { title: 'Lammevakt', body: 'Åpne Lammevakt og se fjøset.', tag: 'other', open: '/', id: '', at: Date.now() }
}

const pages = () => clients.matchAll({ type: 'window', includeUncontrolled: true })

async function show({ title, body, tag, open, id, at }) {
  await registration.showNotification(title, { body, tag, renotify: true, timestamp: at, icon: '/icon-192.png', lang: 'nb', data: open })
  const shown = { id, at, shownAt: Date.now() }
  await (await caches.open(SHOWN)).put(`/${tag}`, Response.json(shown)).catch(() => {}) // a full phone has still shown it
  for (const page of await pages()) page.postMessage({ tag, ...shown })
}

async function go(wanted) {
  const to = new URL(wanted ?? '/', location.origin)
  const path = to.origin === location.origin ? to.pathname : '/' // only the app's own pages
  const all = await pages()
  const page = all.find(({ focused }) => focused) ?? all[0]
  if (!page) return clients.openWindow(path)
  await page.focus().catch(() => {}) // refused without a real tap, and the page must be opened all the same
  if (new URL(page.url).pathname !== path) await page.navigate(path).catch(() => clients.openWindow(path))
}
