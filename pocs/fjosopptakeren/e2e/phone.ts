// What a phone does with web push, for the tests that need its lock screen.
import { expect, type BrowserContext, type Page } from '@playwright/test'
import { makePhone, type Barn } from './barn'

/** Chromium here can't reach a push service. This phone subscribes with our stand-in instead, by the browser's rule that a subscription keeps its key. */
export async function giveSubscription(context: BrowserContext, barn: Barn, path: string) {
  const { read, ...keys } = makePhone()
  await context.grantPermissions(['notifications'])
  await context.addInitScript(({ endpoint, keys }) => {
    const toBytes = (key: string) => Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)).buffer
    const held = () => {
      const key = localStorage.getItem('push')
      return key && ({
        endpoint, options: { applicationServerKey: toBytes(key) }, toJSON: () => ({ endpoint, keys }),
        unsubscribe: async () => (localStorage.removeItem('push'), true),
      } as unknown as PushSubscription) || null
    }
    PushManager.prototype.getSubscription = async () => held()
    PushManager.prototype.subscribe = async (options) => {
      const old = localStorage.getItem('push'), key = options!.applicationServerKey as string
      if (old && old !== key) throw new DOMException('Another key', 'InvalidStateError')
      localStorage.setItem('push', key)
      return held()!
    }
  }, { endpoint: `${barn.push.url}${path}`, keys })
  return { path, /** The alerts sent to it so far, as it reads them. */ got: () => barn.push.got.filter((one) => one.path === path).map(({ body }) => read(body)) }
}

/**
 * Hands an alert to the page's service worker, as the push service would, and waits until the worker has shown it: it keeps that only then.
 * Headless Chromium now and then leaves a shown one out of its own list (2 of 72 tries). Only then is it handed over once more.
 */
export async function deliver(page: Page, alert: { title: string; tag: string; id: string }) {
  const session = await page.context().newCDPSession(page)
  const found = new Promise<string>((resolve) => session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => { if (registrations[0]) resolve(registrations[0].registrationId) }))
  await session.send('ServiceWorker.enable')
  const registrationId = await found
  for (let tries = 0; tries < 3; tries++) {
    const from = await page.evaluate(() => Date.now())
    await session.send('ServiceWorker.deliverPushMessage', { origin: new URL(page.url()).origin, registrationId, data: JSON.stringify(alert) })
    await expect.poll(() => page.evaluate(async ([tag, from]) => {
      const { id, shownAt } = await (await (await caches.open('varsler')).match(`/${tag}`))?.json() ?? {}
      return shownAt >= from ? id : undefined
    }, [alert.tag, from] as const), 'the worker has shown it').toBe(alert.id)
    for (let looks = 0; looks < 10; looks++) {
      if ((await onPhone(page)).some(({ title, tag }) => title === alert.title && tag === alert.tag)) return
      await page.waitForTimeout(100)
    }
  }
}
/** What stands on the phone's lock screen. */
export const onPhone = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, tag }) => ({ title, body, tag })))
/** Taps the one alert there is. Playwright can't, so the worker is told that it was tapped. */
export const tapAlert = (context: BrowserContext) => context.serviceWorkers()[0].evaluate(async () => {
  const self = globalThis as any
  const [notification] = await self.registration.getNotifications()
  self.dispatchEvent(new self.NotificationEvent('notificationclick', { notification }))
})
