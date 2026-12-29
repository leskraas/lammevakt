import { expect, type BrowserContext, type Page } from '@playwright/test'
import { makePhone, type Barn } from './barn'

/** For what waits for the app's first question to its database, which is set up then. */
export const inTime = { timeout: 12_000 }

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
  return { path, keys, /** The alerts sent to it so far, as it reads them. */ got: () => barn.push.got.filter((one) => one.path === path).map(({ body }) => read(body)) }
}

/** Turns alerts on in «Varsler», and waits until the test alert is sent. */
export async function turnOn(page: Page, barn: Barn) {
  await page.goto(`${barn.url}varsler`)
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(page.locator('.lv-said')).toHaveText(/^Prøvevarsel sendt/, inTime)
}

/** Hands an alert to the page's service worker, as the push service would. On a busy machine Chromium loses one now and then, before the worker hears of it, so it is given again. */
export async function deliver(page: Page, alert: object | string) {
  const session = await page.context().newCDPSession(page)
  const found = new Promise<string>((resolve) => session.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    const active = versions.find(({ status }) => status === 'activated')
    if (active) resolve(active.registrationId)
  }))
  await session.send('ServiceWorker.enable')
  const message = { origin: new URL(page.url()).origin, registrationId: await found, data: typeof alert === 'string' ? alert : JSON.stringify(alert) }
  // A worker that is stopped answers nothing, and would hold the test until its time is out.
  const heard = () => Promise.race([
    page.context().serviceWorkers()[0].evaluate(() => {
      const worker = globalThis as unknown as { heard?: number; addEventListener: typeof addEventListener }
      if (worker.heard === undefined) worker.addEventListener('push', () => worker.heard!++)
      return (worker.heard ??= 0)
    }),
    new Promise<never>((_, fail) => setTimeout(fail, 10_000, new Error('The service worker does not answer'))),
  ])
  const before = await heard()
  for (let tries = 0; tries < 5 && (await heard()) === before; tries++) {
    await session.send('ServiceWorker.deliverPushMessage', message)
    for (let wait = 0; wait < 20 && (await heard()) === before; wait++) await page.waitForTimeout(50)
  }
  expect(await heard(), 'the worker heard of the alert').toBeGreaterThan(before)
  await session.detach()
}

/** What stands on the phone's lock screen. */
export const onPhone = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, tag }) => ({ title, body, tag })))

/** Taps the one alert with this tag. Playwright can't, so the worker is told that it was tapped. */
export const tapAlert = (context: BrowserContext, tag = 'gap') => context.serviceWorkers()[0].evaluate(async (tag) => {
  const self = globalThis as any
  const [notification] = await self.registration.getNotifications({ tag })
  self.dispatchEvent(new self.NotificationEvent('notificationclick', { notification }))
}, tag)
