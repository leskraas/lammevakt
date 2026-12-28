import { join } from 'node:path'
import { devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { asksFor, expectGoodPage, KEY, makeKeyPair, makePhone, takeUp, test, type Barn } from './barn'

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }
test.use({ channel: 'chromium', userAgent: PHONE.userAgent }) // the headless shell always says no to notifications

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const says = (page: Page) => page.locator('.lv-said')
const inTime = { timeout: 12_000 } // the first save starts the database
const SHOTS = process.env.SHOTS
/** Checks the page at four widths, and keeps a picture of it when a folder is given. */
async function look(page: Page, name: string) {
  await expectGoodPage(page)
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}

/** Chromium here can't reach a push service. This phone subscribes with our stand-in instead, by the browser's rule that a subscription keeps its key. */
async function giveSubscription(context: BrowserContext, barn: Barn, path: string) {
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

/** Hands an alert to the page's service worker, as the push service would. */
async function deliver(page: Page, alert: object) {
  const session = await page.context().newCDPSession(page)
  const found = new Promise<string>((resolve) => session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => { if (registrations[0]) resolve(registrations[0].registrationId) }))
  await session.send('ServiceWorker.enable')
  await session.send('ServiceWorker.deliverPushMessage', { origin: new URL(page.url()).origin, registrationId: await found, data: JSON.stringify(alert) })
  await session.detach()
}
/** What stands on the phone's lock screen. */
const onPhone = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, tag }) => ({ title, body, tag })))
/** Taps the one alert there is. Playwright can't, so the worker is told that it was tapped. */
const tapAlert = (context: BrowserContext) => context.serviceWorkers()[0].evaluate(async () => {
  const self = globalThis as any
  const [notification] = await self.registration.getNotifications()
  self.dispatchEvent(new self.NotificationEvent('notificationclick', { notification }))
})

const second = async (browser: Browser, barn: Barn, name: string) => {
  const context = await browser.newContext(PHONE)
  await barn.join(context.request, name)
  return context
}

test.describe('the receiver watches', () => {
  test.use({ watches: true })

  test('from «Slå på» to a test alert, one blind alert that opens «Fjøset», and one when the pictures are back', async ({ page, context, barn, browser }) => {
    test.setTimeout(120_000)
    const mine = await giveSubscription(context, barn, '/mine')
    await page.goto(barn.url)
    await barn.upload(page, '#345')
    await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible(inTime)
    await page.getByRole('link', { name: 'Denne telefonen får ingen varsler' }).tap()
    await expect(heading(page, 'Varsler er av.')).toBeFocused()
    await expect(page.getByText('når det ikke har kommet bilder på 10 min')).toBeVisible()
    await look(page, 'varsler-av')
    await page.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(heading(page, 'Varsler er på.')).toBeFocused(inTime)
    await expect(says(page)).toHaveText(/^Prøvevarsel sendt \d\d:\d\d$/, inTime)
    await look(page, 'varsler-sendt')
    const [sent] = mine.got()
    expect(sent).toMatchObject({ title: 'Prøvevarsel', body: 'Varsler når fram til denne telefonen.', open: '/' })
    await deliver(page, sent)
    await expect(says(page)).toHaveText(/^Prøvevarsel kom \d\d:\d\d$/)
    await look(page, 'varsler-pa')
    expect(await onPhone(page)).toEqual([{ title: sent.title, body: sent.body, tag: 'test' }])

    // The pictures stop. The other phone's push service is down at first, and mine is not told twice for its sake.
    const kari = await second(browser, barn, 'Kari'), hers = await giveSubscription(kari, barn, '/hers'), karis = await kari.newPage()
    await karis.goto(`${barn.url}varsler`)
    await karis.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(heading(karis, 'Varsler er på.')).toBeVisible(inTime)
    await expect(says(karis)).toHaveText(/sendt/, inTime)
    barn.push.answer = (path) => (path === '/hers' ? 503 : 201)
    barn.age(11 * 60)
    await expect.poll(() => mine.got().length, inTime).toBe(2)
    await expect.poll(() => hers.got().length, inTime).toBeGreaterThan(2)
    barn.push.answer = () => 201
    const blind = mine.got()[1]
    expect([blind.title, blind.body]).toEqual([expect.stringMatching(/^Ingen bilder siden \d\d:\d\d$/), 'Grense 10 min uten bilder.'])
    await expect.poll(() => barn.log().split('answered 503').length, 'she is tried until she is reached').toBeGreaterThan(1)
    await page.waitForTimeout(2_500)
    expect([mine.got().length, hers.got().at(-1).title]).toEqual([2, blind.title])
    const hersSoFar = hers.got().length

    await page.goto(barn.url)
    await expect(page.getByText('Ingen varsel ennå')).toBeVisible(inTime)
    await page.goto(`${barn.url}natta`)
    await deliver(page, blind)
    await expect.poll(() => onPhone(page)).toContainEqual({ title: blind.title, body: blind.body, tag: 'gap' })
    await page.evaluate(async () => { for (const one of await (await navigator.serviceWorker.ready).getNotifications({ tag: 'test' })) one.close() })
    await tapAlert(context)
    await page.waitForURL(barn.url)
    await expect(page.getByText(/^Gammelt bilde, \d\d:\d\d$/)).toBeVisible(inTime)
    await expect(page.getByText(/^Varsel sendt \d\d:\d\d$/)).toBeVisible()
    await look(page, 'fjoset-varslet')

    await barn.upload(page, '#543')
    await expect.poll(() => mine.got().length, inTime).toBe(3)
    const back = mine.got()[2]
    expect([back.title, back.body]).toEqual(['Bildene er tilbake', expect.stringMatching(/^Borte i 1[12] min, \d\d:\d\d–\d\d:\d\d\.$/)])
    await page.waitForTimeout(2_500)
    expect([mine.got().length, hers.got().length]).toEqual([3, hersSoFar + 1])
    await deliver(page, back)
    await expect.poll(() => onPhone(page), 'it takes the place of the blind one').toEqual([{ title: back.title, body: back.body, tag: 'gap' }])
    for (const secret of ['/mine', '/hers', KEY]) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
    await kari.close()
  })
})

test('a phone the app has lost is stored again, one from another key pair is off, and «Slå av» works without contact', async ({ page, context, barn }) => {
  test.setTimeout(60_000)
  const mine = await giveSubscription(context, barn, '/mine')
  await page.goto(`${barn.url}varsler`)
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(says(page)).toHaveText(/sendt/, inTime)

  barn.push.answer = () => 410
  await page.getByRole('button', { name: 'Prøv varselet' }).tap()
  await expect(says(page)).toHaveText('Ikke sendt. Får ikke kontakt med Lammevakt.')
  await look(page, 'varsler-ikke-sendt')
  barn.push.answer = () => 201
  await page.getByRole('button', { name: 'Prøv varselet' }).tap()
  await expect(says(page)).toHaveText('Sender prøvevarsel')
  await expect(says(page), 'it is forgotten').toHaveText('Ikke sendt. Får ikke kontakt med Lammevakt.')
  const saves = asksFor(page, '/_serverFn/')
  await page.goto(barn.url)
  await expect(heading(page, 'Fjøset')).toBeVisible()
  await expect(page.getByText('får ingen varsler')).toHaveCount(0)
  await page.goto(`${barn.url}varsler`)
  await expect(heading(page, 'Varsler er på.')).toBeVisible()
  await page.waitForTimeout(500)
  const before = mine.got().length
  await page.getByRole('button', { name: 'Prøv varselet' }).tap()
  await expect(says(page), 'it is stored again').toHaveText(/^Prøvevarsel sendt/)
  expect(mine.got().length).toBe(before + 1)
  expect(saves.length).toBeGreaterThan(0)

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Slå av varsler' }).tap()
  await expect(heading(page, 'Varsler er av.')).toBeFocused()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(heading(page, 'Varsler er på.')).toBeVisible(inTime)

  await page.evaluate((key) => localStorage.setItem('push', key), makeKeyPair().public)
  await page.goto(barn.url)
  await expect(page.getByText('får ingen varsler')).toBeVisible(inTime)
  await page.goto(`${barn.url}varsler`)
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(heading(page, 'Varsler er på.')).toBeVisible(inTime)
})

const OLD = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1'
for (const [name, userAgent, words] of [
  ['safari', devices['iPhone 15'].userAgent, 'iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.'],
  ['gammel', OLD, 'iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.'],
  ['uten', PHONE.userAgent, 'Denne nettleseren kan ikke få varsler.'],
] as const) {
  test(`a phone that can't get alerts says why: ${name}`, async ({ barn, browser }) => {
    const context = await browser.newContext({ ...PHONE, userAgent })
    await barn.join(context.request, 'Kari')
    await context.addInitScript(() => {
      delete (window as any).PushManager
      if (/iPhone/.test(navigator.userAgent)) Object.defineProperty(navigator, 'standalone', { value: false })
    })
    const page = await context.newPage()
    await page.goto(`${barn.url}varsler`)
    await expect(page.getByText(words)).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(0)
    await look(page, `varsler-${name}`)
    await context.close()
  })
}

test('the question dismissed, then refused, then opened again in the phone’s settings', async ({ page, context, barn }) => {
  await giveSubscription(context, barn, '/mine')
  const answer = (said: string) => page.evaluate((said) => {
    Object.defineProperty(Notification, 'permission', { get: () => said, configurable: true })
    Notification.requestPermission = async () => said as NotificationPermission
  }, said)
  await page.goto(`${barn.url}varsler`)
  await expect(heading(page, 'Varsler er av.')).toBeVisible()
  await answer('default')
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(says(page)).toHaveText('Ikke slått på. Telefonen har ikke fått lov ennå.')
  await look(page, 'varsler-nei')
  await answer('denied')
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(page.getByText('Telefonen har sperret varsler fra Lammevakt.')).toBeVisible()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(heading(page, 'Varsler er av.')).toBeFocused()
  await look(page, 'varsler-sperret')
  await answer('default')
  await takeUp(page)
  await expect(page.getByRole('button', { name: 'Slå på varsler' })).toBeVisible()
})

test('only the receiver’s key opens `/varsel`, and it opens nothing else', async ({ page, barn, request }) => {
  const ask = async (body: unknown, authorization = `Bearer ${KEY}`) =>
    (await request.post(`${barn.url}varsel`, { headers: { authorization, 'content-type': 'application/json' }, data: typeof body === 'string' ? body : JSON.stringify(body) })).status()
  const gap = { camera: 'cam-1', from: '2027-04-07T00:34:12.000Z', to: null, minutes: 10 }
  expect(await ask(gap)).toBe(200)
  for (const wrong of ['', '[]', { ...gap, from: 'i natt' }, { ...gap, to: gap.from }, { ...gap, minutes: 0 }, { ...gap, to: undefined }]) expect(await ask(wrong)).toBe(400)
  expect(await ask({ ...gap, camera: 'cam-2' })).toBe(404)
  expect(await ask(gap, 'Bearer wrong')).toBe(401)
  expect((await page.request.post(`${barn.url}varsel`, { data: gap })).status(), 'a phone that is in').toBe(401)
  const key = { authorization: `Bearer ${KEY}` }
  for (const path of ['varsel', '', 'natta', 'varsler']) expect((await request.get(`${barn.url}${path}`, { headers: key })).status(), path).toBe(401)
})

test('the words of a gap, and nobody who is removed gets them', async ({ page, context, barn, browser, request }) => {
  test.setTimeout(60_000)
  const mine = await giveSubscription(context, barn, '/mine')
  const kari = await second(browser, barn, 'Kari'), hers = await giveSubscription(kari, barn, '/hers'), karis = await kari.newPage()
  for (const one of [page, karis]) {
    await one.goto(`${barn.url}varsler`)
    await one.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(says(one)).toHaveText(/sendt/, inTime)
  }
  const tell = async (from: string, to: string | null) =>
    expect((await request.post(`${barn.url}varsel`, { headers: { authorization: `Bearer ${KEY}` }, data: { camera: 'cam-1', from, to, minutes: 3 } })).status()).toBe(200)
  const last = (phone: typeof mine) => { const { title, body } = phone.got().at(-1); return `${title} / ${body}` }

  await tell('2026-04-04T18:08:00.000Z', null)
  expect(last(mine)).toBe('Ingen bilder siden 4. april 20:08 / Grense 3 min uten bilder.')
  await tell('2026-04-04T18:08:00.000Z', '2026-04-06T22:17:00.000Z')
  expect(last(mine)).toBe('Bildene er tilbake / Borte i 52 t 9 min, siden 4. april 20:08.')
  // The clocks went back: 01:30 to 02:30 is an hour as written, and two hours as lived.
  await tell('2026-10-24T23:30:00.000Z', '2026-10-25T01:30:00.000Z')
  expect(last(mine)).toBe('Bildene er tilbake / Borte i 1 t, siden 25. oktober 01:30.')
  expect(hers.got().length).toBe(4)

  await page.goto(`${barn.url}folk`)
  await page.getByRole('button', { name: 'Fjern: Kari' }).tap()
  await expect(page.getByText('Er ikke med lenger')).toBeVisible(inTime)
  await tell('2026-11-01T00:00:00.000Z', null)
  expect([mine.got().length, hers.got().length]).toEqual([5, 4])
  await page.getByRole('button', { name: 'Angre: Kari' }).tap()
  await expect(page.getByRole('button', { name: 'Fjern: Kari' })).toBeVisible(inTime)
  await tell('2026-11-01T00:00:00.000Z', null)
  expect([mine.got().length, hers.got().length]).toEqual([5, 5])
  await kari.close()
})
