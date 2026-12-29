import { join } from 'node:path'
import { devices, expect, type Browser, type Page } from '@playwright/test'
import { asksFor, expectGoodPage, KEY, makeKeyPair, takeUp, test, type Barn } from './barn'
import { deliver, giveSubscription, inTime, onPhone, tapAlert, turnOn } from './push'

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }
test.use({ channel: 'chromium', userAgent: PHONE.userAgent, watches: true }) // the headless shell always says no to notifications

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const says = (page: Page) => page.locator('.lv-said')
const SHOTS = process.env.SHOTS
/** Checks the page at four widths, and keeps a picture of it when a folder is given. */
async function look(page: Page, name: string) {
  await expectGoodPage(page)
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}

const second = async (browser: Browser, barn: Barn, name: string) => {
  const context = await browser.newContext(PHONE)
  await barn.join(context.request, name)
  return context
}

test.describe('through a night', () => {
  test('from «Slå på» to a test alert, one blind alert that opens «Fjøset», and one when the pictures are back', async ({ page, context, barn, browser }) => {
    test.setTimeout(120_000)
    const mine = await giveSubscription(context, barn, '/mine')
    await page.goto(barn.url)
    await barn.upload(page, '#345')
    await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible(inTime)
    await page.getByRole('link', { name: 'Denne telefonen får ingen varsler' }).tap()
    await expect(heading(page, 'Varsler er av.')).toBeFocused()
    await expect(page.getByText('når det ikke har kommet bilder på 10 min')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Lammevakt leter ikke etter lam ennå' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Når du ikke hører varselet' })).toBeVisible()
    await look(page, 'varsler-av')
    await page.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(heading(page, 'Varsler er på.')).toBeFocused(inTime)
    await expect(says(page)).toHaveText(/^Prøvevarsel sendt \d\d:\d\d$/, inTime)
    await look(page, 'varsler-sendt')
    await expect(page.getByText('iPhone: slipp Lammevakt gjennom under Fokus')).toBeVisible()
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
    await expect.poll(async () => (await onPhone(page)).filter(({ tag }) => tag === 'gap'), 'it takes the place of the blind one').toEqual([{ title: back.title, body: back.body, tag: 'gap' }])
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
for (const [name, userAgent, words, steps] of [
  ['safari', devices['iPhone 15'].userAgent, 'iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.', 4],
  ['gammel', OLD, 'iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.', 0],
  ['uten', PHONE.userAgent, 'Denne nettleseren kan ikke få varsler.', 0],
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
    await expect(page.locator('.ac-steps li'), 'what to do about it').toHaveCount(steps)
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

test('«Varsler» asks once for each thing, and nothing while it stays open', async ({ page, context, barn }) => {
  test.setTimeout(60_000)
  const mine = await giveSubscription(context, barn, '/mine')
  const asked = asksFor(page, '/_serverFn/')
  /** What was asked since the last look, when the page is quiet. */
  const since = async () => {
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(700)
    return asked.splice(0).length
  }
  await page.goto(`${barn.url}varsler`)
  await expect(heading(page, 'Varsler er av.')).toBeVisible()
  expect(await since(), 'opened with them off: the limit').toBe(1)
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(says(page)).toHaveText(/sendt/, inTime)
  expect(await since(), 'the key, the phone and the test').toBe(3)
  await page.getByRole('button', { name: 'Prøv varselet' }).tap()
  await expect.poll(() => mine.got().length).toBe(2)
  await expect(says(page)).toHaveText(/sendt/)
  expect(await since(), 'the test').toBe(1)
  await page.waitForTimeout(6_000)
  expect(await since(), 'open').toBe(0)

  const [first, second] = mine.got()
  await deliver(page, first)
  await page.waitForTimeout(500)
  await expect(says(page), 'an earlier test says nothing about this one').toHaveText(/^Prøvevarsel sendt/)
  await deliver(page, second)
  await expect(says(page)).toHaveText(/^Prøvevarsel kom/)

  await page.reload()
  await expect(heading(page, 'Varsler er på.')).toBeVisible()
  expect(await since(), 'opened with them on: the limit, and that the app still has the phone').toBe(2)
  const saves: string[] = []
  page.on('request', (request) => request.method() === 'POST' && saves.push(request.url()))
  await page.goto(barn.url)
  await expect(heading(page, 'Fjøset')).toBeVisible()
  await page.waitForTimeout(6_000)
  expect(saves, '«Fjøset» with them on, for 6 seconds').toHaveLength(1)
  await page.goto(`${barn.url}varsler`)
  await expect(heading(page, 'Varsler er på.')).toBeVisible()
  await since()
  await page.getByRole('button', { name: 'Slå av varsler' }).tap()
  await expect(heading(page, 'Varsler er av.')).toBeVisible()
  expect(await since(), 'turned off').toBe(1)
})

test.describe('with alerts after 3 minutes', () => {
  test.use({ minutes: 3 })
  test('the page says 3 minutes', async ({ page, barn }) => {
    await page.goto(`${barn.url}varsler`)
    await expect(page.getByText('når det ikke har kommet bilder på 3\u00a0min')).toBeVisible()
  })
})

test.describe('the receiver sends no alerts', () => {
  test.use({ watches: false })
  test('no page says that they are on, though the phone has turned them on', async ({ page, context, barn }) => {
    test.setTimeout(60_000)
    const NOT_YET = 'Lammevakt varsler ikke ennå når bildene stopper. Maskinen som tar imot bildene, må settes opp først.'
    await giveSubscription(context, barn, '/mine')
    await page.goto(`${barn.url}varsler`)
    await expect(heading(page, 'Varsler er av.')).toBeVisible()
    await expect(page.getByText(NOT_YET)).toBeVisible()
    await expect(page.getByText('ett varsel når')).toHaveCount(0)
    await page.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(heading(page, 'Varsler kommer ikke ennå.')).toBeVisible(inTime)
    await expect(page.getByText(NOT_YET)).toBeVisible()
    await expect(says(page), 'the test alert works').toHaveText(/^Prøvevarsel sendt/, inTime)
    await look(page, 'varsler-ikke-satt-opp')
    await page.goto(`${barn.url}garden`)
    await expect(page.getByText('Kommer ikke ennå')).toBeVisible()
    await look(page, 'garden-varsler-ikke-satt-opp')
    await page.goto(barn.url)
    await barn.upload(page, '#345')
    await expect(page.getByRole('link', { name: 'Denne telefonen får ingen varsler Se hvorfor' })).toBeVisible(inTime)
    await look(page, 'fjoset-varsler-ikke-satt-opp')
  })
})

test('a test alert that does not come says so, and one that comes late still counts', async ({ page, context, barn }) => {
  const mine = await giveSubscription(context, barn, '/mine')
  await page.clock.install()
  await turnOn(page, barn)
  await page.clock.fastForward(31_000)
  await expect(says(page)).toHaveText(/^Sendt \d\d:\d\d, men ikke kommet ennå\.$/)
  await look(page, 'varsler-ikke-kommet')
  await deliver(page, mine.got()[0])
  await expect(says(page)).toHaveText(/^Prøvevarsel kom \d\d:\d\d$/)
})

test('without an answer they are not turned on, and the same button then turns them on', async ({ page, context, barn }) => {
  test.setTimeout(60_000) // it waits three times for as long as the first question to the database may take
  await giveSubscription(context, barn, '/mine')
  await page.goto(`${barn.url}varsler`)
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(says(page)).toHaveText('Ikke slått på. Får ikke kontakt med Lammevakt.', inTime)
  await expect(heading(page, 'Varsler er av.')).toBeVisible()
  await look(page, 'varsler-ikke-slatt-pa')
  await page.unroute('**/_serverFn/**')
  await page.getByRole('button', { name: 'Slå på varsler' }).tap()
  await expect(heading(page, 'Varsler er på.')).toBeVisible(inTime)

  // Without an answer the last word stands, and no limit is promised that is not known.
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.reload()
  await expect(heading(page, 'Varsler er på.')).toBeVisible()
  await expect(page.getByText('når det ikke har kommet bilder på en stund, og ett')).toBeVisible()
})

test('an alert always shows something, and a tap opens only our own pages', async ({ page, context, barn }) => {
  test.setTimeout(60_000) // what it may wait for, turning alerts on and three deliveries, is more than 30 seconds
  await giveSubscription(context, barn, '/mine')
  await turnOn(page, barn)
  await deliver(page, 'not JSON')
  await expect.poll(() => onPhone(page)).toEqual([{ title: 'Lammevakt', body: 'Åpne Lammevakt og se fjøset.', tag: 'other' }])
  await deliver(page, { title: 'T' })
  await expect.poll(() => onPhone(page), 'one without a tag too').toEqual([{ title: 'T', body: 'Åpne Lammevakt og se fjøset.', tag: 'other' }])
  await deliver(page, { title: 'Et annet sted', body: 'B', tag: 'gap', open: '//elsewhere.example/folk', id: '1', at: Date.now() })
  await expect.poll(() => onPhone(page)).toHaveLength(2)
  await tapAlert(context)
  await expect(page).toHaveURL(barn.url)
})

test('only a push address is stored', async ({ page, context, barn }) => {
  test.setTimeout(120_000)
  await giveSubscription(context, barn, '/mine')
  await page.goto(`${barn.url}varsler`)
  // The browser's part is ours, so it can give the app anything.
  for (const address of ['http://push.example/a', 'http://127.0.0.1.push.example/a', 'http://localhost/a', 'file:///a', 'a', ['https://push.example/a'], 'http://127.0.0.1:1/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://localhost/a', 'https://push.example:8443/a', 'https://name@push.example/a']) {
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.evaluate((address) => {
      const subscribe = PushManager.prototype.subscribe
      PushManager.prototype.subscribe = async function (options) {
        const held = await subscribe.call(this, options)
        return Object.assign(held, { toJSON: ((given) => () => ({ ...given, endpoint: address }))(held.toJSON()) }) as PushSubscription
      }
    }, address)
    await page.getByRole('button', { name: 'Slå på varsler' }).tap()
    await expect(says(page), String(address)).toHaveText('Ikke slått på. Får ikke kontakt med Lammevakt.', inTime)
  }
})

const [pair, another] = [makeKeyPair(), makeKeyPair()]
for (const [what, settings, why] of [
  ['the key pair missing', { keyPair: { public: '', private: '' } }, 'VAPID_PUBLIC_KEY must be set'],
  ['only the public key', { keyPair: { public: pair.public, private: '' } }, 'VAPID_PRIVATE_KEY must be set'],
  ['only the private key', { keyPair: { public: '', private: pair.private } }, 'VAPID_PUBLIC_KEY must be set'],
  ['two keys that do not belong together', { keyPair: { public: pair.public, private: another.private } }, 'do not belong together'],
  ['the database out of reach', { databaseUrl: 'postgres://bruker:hemmelig@base.invalid/varsler' }, 'The phone is not stored: Error connecting to database'],
] as const) {
  test.describe(what, () => {
    test.use(settings)
    test('only turning alerts on fails, and the log says why without a secret', async ({ page, context, barn }) => {
      await giveSubscription(context, barn, '/mine')
      await page.goto(`${barn.url}varsler`)
      await page.getByRole('button', { name: 'Slå på varsler' }).tap()
      await expect(says(page)).toHaveText('Ikke slått på. Får ikke kontakt med Lammevakt.', inTime)
      await expect(heading(page, 'Varsler er av.')).toBeVisible()
      expect(barn.log()).toContain(why)
      for (const secret of [pair.public, pair.private, another.private, '/mine', 'hemmelig', 'base.invalid']) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
      for (const path of ['', 'natta', 'tall']) {
        await page.goto(barn.url + path)
        await expect(page.getByText(/^Ingen bilder ennå/)).toBeVisible()
      }
    })
  })
}
