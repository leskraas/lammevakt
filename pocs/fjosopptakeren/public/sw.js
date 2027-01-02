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

/** The alert, or one that is right whatever came: a push that shows nothing can lose the phone its alerts. What an alert lacks is from that one too. */
function read(data) {
  let alert
  try {
    alert = data.json()
  } catch {}
  const other = { title: 'Lammevakt', body: 'Åpne Lammevakt og se fjøset.', tag: 'other', open: '/', id: '', at: Date.now() }
  return alert?.title ? { ...other, ...alert, tag: alert.tag || other.tag } : other
}

const pages = () => clients.matchAll({ type: 'window', includeUncontrolled: true })

/** The picture as the phone itself may see it, or nothing after 3 seconds, without one, or where an alert can't show any. */
async function fetchPicture(address) {
  if (!address || !('image' in Notification.prototype)) return
  try {
    const answer = await fetch(address, { signal: AbortSignal.timeout(3_000) })
    if (!answer.ok) return
    const reader = new FileReader()
    const read = new Promise((done) => { reader.onloadend = done })
    reader.readAsDataURL(await answer.blob())
    await read
    return reader.result ?? undefined
  } catch {} // the words are enough alone
}

async function show({ title, body, tag, open, id, at, picture }) {
  const image = await fetchPicture(picture)
  await registration.showNotification(title, { body, tag, renotify: true, timestamp: at, icon: '/icon-192.png', lang: 'nb', data: open, ...(image && { image }) })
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
  if (!(await isOpened(page, path))) await page.navigate(path).catch(() => clients.openWindow(path))
}

/** Has the page go there itself (src/routes/__root.tsx), so that a mark that waits in it is not lost. False when it does not answer, and must be loaded again. The worker can't tell where it is: `page.url` is where it was loaded. */
const isOpened = (page, path) => new Promise((resolve) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => resolve(true)
  setTimeout(resolve, 1_000, false)
  page.postMessage({ open: path }, [port2])
})
