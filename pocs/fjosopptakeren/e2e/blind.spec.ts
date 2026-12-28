import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { joinAs, KEY, makeKeyPair, type Barn } from './barn'
import { deliver, standInForPush, test, type Push } from './push'

test.use({ channel: 'chromium' })

// 02:34 in Norway, today: an alert's words have the date when it is long ago.
const FROM = '2027-04-07T00:34:12.000Z'
const TO = '2027-04-07T01:11:48.000Z'
const GAP = { camera: 'cam-1', from: FROM, to: null as string | null, minutes: 10 }
/** The app's server believes it is this time. */
const at = (time: string) => `const real = Date, shift = real.parse('${time}') - real.now(); globalThis.Date = class extends real { constructor(...a) { a.length ? super(...a) : super(real.now() + shift) } static now() { return real.now() + shift } }`

const tell = (request: APIRequestContext, barn: Barn, data: unknown = GAP, headers: Record<string, string> = { authorization: `Bearer ${KEY}` }) =>
  request.post(`${barn.url}varsel`, { data: typeof data === 'string' ? Buffer.from(data) : data as object, headers, maxRedirects: 0 })

/** Turns alerts on in the page, and gives a way to store more phones as other people, by the same question. */
async function turnOn(page: Page, barn: Barn, push: Push) {
  const phone = push.phone()
  await standInForPush(page, [phone])
  await page.goto(`${barn.url}varsler`)
  const saved = page.waitForRequest((sent) => sent.method() === 'POST' && !!sent.postData()?.includes(phone.subscription.auth))
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(page.getByRole('status')).toHaveText(/^Prøvevarsel sendt/, { timeout: 15_000 })
  const sent = await saved
  const headers = await sent.allHeaders()
  phone.alerts.length = 0
  return {
    phone,
    async another(cookie: string) {
      const more = push.phone()
      let body = sent.postData()!
      for (const part of ['endpoint', 'p256dh', 'auth'] as const) body = body.replace(phone.subscription[part], more.subscription[part])
      const status = await fetch(sent.url(), { method: 'POST', headers: { ...Object.fromEntries(Object.entries(headers).filter(([name]) => !name.startsWith(':') && !['content-length', 'connection', 'host'].includes(name))), cookie }, body }).then((answer) => answer.status)
      expect(status).toBe(200)
      return more
    },
  }
}

test.describe('told by the receiver', () => {
  test.use({ preload: at('2027-04-07T01:20:00Z') })

  test('each phone hears it once, and that the pictures are back once; a phone that fails is told again alone', async ({ page, barn, push, request, playwright }) => {
    const { phone: mine, another } = await turnOn(page, barn, push)
    const kari = await playwright.request.newContext()
    const { cookie } = await joinAs(kari, barn.url, 'Kari')
    const [hers, gone] = [await another(cookie), await another(cookie)]
    push.answer(hers, 503)
    push.answer(gone, 410)
    const asked = push.asked.length
    expect((await tell(request, barn)).status(), 'hers has not heard').toBe(503)
    expect(push.asked.length - asked).toBe(3)
    push.answer(hers, 201)
    const answer = await tell(request, barn)
    expect([answer.status(), await answer.json()]).toEqual([200, { told: 2 }])
    expect((await tell(request, barn)).status()).toBe(200)
    expect(push.asked.length - asked, 'the one that is gone is forgotten, and nobody hears it twice').toBe(4)
    const blind = { title: 'Ingen bilder siden 02:34', body: 'Grense 10 min uten bilder.', tag: 'pictures', open: '/' }
    expect([mine.alerts, hers.alerts, gone.alerts]).toEqual([[blind], [blind], []])
    expect(push.asked.at(-1)!.headers).toMatchObject({ urgency: 'high', ttl: '86400', topic: 'pictures' })

    for (let i = 0; i < 2; i++) expect((await tell(request, barn, { ...GAP, to: TO })).status()).toBe(200)
    const back = { title: 'Bildene er tilbake', body: 'Borte i 37 min, 02:34–03:11.', tag: 'pictures', open: '/' }
    expect([mine.alerts, hers.alerts]).toEqual([[blind, back], [blind, back]])
    expect((await tell(request, barn, { ...GAP, from: TO })).status(), 'they stop again').toBe(200)
    expect(mine.alerts.at(-1)!.title).toBe('Ingen bilder siden 03:11')
    await kari.dispose()
  })

  test('a removed person hears no more, not by the test alert either, and hears again when let in', async ({ page, barn, push, request, playwright }) => {
    const { phone: mine, another } = await turnOn(page, barn, push)
    const kari = await playwright.request.newContext()
    const hers = await another((await joinAs(kari, barn.url, 'Kari')).cookie)
    await page.goto(`${barn.url}folk`)
    await page.getByRole('button', { name: 'Fjern Kari' }).tap()
    await expect(page.getByRole('button', { name: 'Angre fjerning av Kari' })).toBeVisible()
    expect(await (await tell(request, barn)).json()).toEqual({ told: 1 })
    expect([mine.alerts.length, hers.alerts.length]).toEqual([1, 0])
    await page.getByRole('button', { name: 'Angre fjerning av Kari' }).tap()
    await expect(page.getByRole('button', { name: 'Fjern Kari' })).toBeVisible()
    expect((await tell(request, barn, { ...GAP, to: TO })).status()).toBe(200)
    expect([mine.alerts.length, hers.alerts.length]).toEqual([2, 1])
    await kari.dispose()
  })

  test('a push service that is silent, down or points elsewhere holds the others up for no more than 5 seconds, and gets no answer of yes', async ({ page, barn, push, request, context }) => {
    test.setTimeout(60_000)
    const { phone: mine, another } = await turnOn(page, barn, push)
    const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join('; ')
    const slow = await another(cookie)
    for (const how of ['silent', 500, 429, 403, 307] as const) {
      push.answer(slow, how)
      const started = Date.now()
      expect((await tell(request, barn)).status(), String(how)).toBe(503)
      expect(Date.now() - started).toBeLessThan(9_000)
    }
    expect(mine.alerts, 'once, though it was asked five times').toHaveLength(1)
    expect(push.asked.some(({ path }) => path === '/elsewhere')).toBe(false)
    for (const secret of [slow.address, slow.subscription.auth, KEY]) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
  })

  test('only the receiver’s key opens it, and nonsense alerts nobody', async ({ page, barn, push, request, context }) => {
    const { phone } = await turnOn(page, barn, push)
    const asked = push.asked.length
    for (const headers of [{}, { authorization: `Bearer ${KEY}x` }, { authorization: KEY }] as Record<string, string>[]) expect((await tell(request, barn, GAP, headers)).status()).toBe(401)
    expect((await tell(context.request, barn, GAP, {})).status(), 'nor does a phone that is in').toBe(401)
    for (const nonsense of [{}, [], 'null', 'not JSON', '', { ...GAP, camera: 'cam-2' }, { ...GAP, from: 'i går' }, { ...GAP, to: FROM }, { ...GAP, to: undefined }, { ...GAP, minutes: '10' }, { ...GAP, minutes: 0 }]) {
      expect((await tell(request, barn, nonsense)).status(), JSON.stringify(nonsense)).toBe(400)
    }
    expect(push.asked).toHaveLength(asked)
    expect(phone.alerts).toHaveLength(0)
  })
})

test.describe('told late', () => {
  test.use({ preload: at('2027-04-07T14:00:00Z') })
  test('a time over 20 hours ago has its date', async ({ page, barn, push, request }) => {
    const { phone } = await turnOn(page, barn, push)
    const from = '2027-04-04T18:08:40Z'
    await tell(request, barn, { ...GAP, from })
    await tell(request, barn, { ...GAP, from, to: '2027-04-06T22:17:05Z' })
    expect(phone.alerts.map(({ title, body }) => `${title}. ${body}`.replaceAll('\u00a0', ' '))).toEqual([
      'Ingen bilder siden 4. april 20:08. Grense 10 min uten bilder.',
      'Bildene er tilbake. Borte i 52 t 9 min, siden 4. april 20:08.',
    ])
  })
})

for (const [what, settings] of [
  ['without a key pair', { keyPair: { public: '', private: '' } }],
  ['with two keys that do not belong together', { keyPair: { public: makeKeyPair().public, private: makeKeyPair().private } }],
  ['without a database', { databaseUrl: 'postgres://bruker:hemmelig@base.invalid/varsler' }],
] as const) {
  test.describe(what, () => {
    test.use(settings)
    test('the receiver gets no yes, and asks again', async ({ barn, request }) => {
      expect((await tell(request, barn)).status()).toBe(503)
      expect((await tell(request, barn, {})).status(), 'the check of the key alerts nobody').toBe(400)
    })
  })
}

test.describe('with a receiver that keeps watch', () => {
  test.use({ alerts: true })

  test('day one: on, the test comes, the pictures stop, one alert opens the last picture, and one says that they are back', async ({ page, barn, push }) => {
    test.setTimeout(60_000)
    await page.goto(barn.url)
    const picture = await barn.upload(page, '#555')
    const { phone } = await turnOn(page, barn, push)
    await page.waitForTimeout(1_500)
    expect(phone.alerts, 'pictures come').toEqual([])
    barn.age(11 * 60)
    await expect.poll(() => phone.alerts.length, { timeout: 10_000 }).toBe(1)
    const since = new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(await barn.receivedAt())
    expect(phone.alerts[0]).toMatchObject({ title: `Ingen bilder siden ${since}`, body: 'Grense 10 min uten bilder.' })
    await page.waitForTimeout(2_000)
    expect(phone.alerts, 'one, and no more').toHaveLength(1)

    await deliver(page, phone.alerts[0])
    await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length)).toBe(1)
    await page.context().serviceWorkers()[0].evaluate(async () => {
      const [notification] = await (self as unknown as { registration: ServiceWorkerRegistration }).registration.getNotifications()
      self.dispatchEvent(new (self as any).NotificationEvent('notificationclick', { notification }))
    })
    await expect(page).toHaveURL(barn.url)
    await expect(page.getByRole('img', { name: new RegExp(`bilde fra fjøset, ${since}`, 'i') })).toBeVisible()

    barn.send(picture)
    await expect.poll(() => phone.alerts.length, { timeout: 10_000 }).toBe(2)
    expect(phone.alerts[1].title).toBe('Bildene er tilbake')
    expect(phone.alerts[1].body).toMatch(new RegExp(`^Borte i 1[12] min, ${since}–\\d\\d:\\d\\d\\.$`))
    await page.waitForTimeout(1_500)
    expect(phone.alerts).toHaveLength(2)
  })

  test('a phone that can not be reached is told when it can', async ({ page, barn, push }) => {
    test.setTimeout(60_000)
    await page.goto(barn.url)
    await barn.upload(page, '#555')
    const { phone } = await turnOn(page, barn, push)
    push.answer(phone, 503)
    barn.age(11 * 60)
    const before = push.asked.length
    await expect.poll(() => push.asked.length - before, { timeout: 10_000 }).toBeGreaterThan(2)
    push.answer(phone, 201)
    await expect.poll(() => phone.alerts.length, { timeout: 10_000 }).toBe(1)
  })
})
