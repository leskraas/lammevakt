import { expect, type Page } from '@playwright/test'
import { asksFor, CODE, expectGoodPage, makeKeyPair, test } from './barn'

test.use({ channel: 'chromium' }) // the headless shell always says no to notifications

const button = (page: Page) => page.getByRole('button')
const off = (page: Page) => page.getByRole('heading', { name: 'Varsler er av' })
const on = (page: Page) => page.getByRole('heading', { name: 'Varsler er på' })
const NO_CONTACT = 'Ikke slått på. Får ikke kontakt med Lammevakt.'
const inTime = { timeout: 12_000 } // the app has 10 seconds, and the first save starts the database

/** Chromium here can't reach a push service, so this stands in for it, with the browser's rule that a subscription keeps its key. The phone says yes. */
async function openAlerts(page: Page, url: string, address = 'https://push.example/first-phone') {
  await page.context().grantPermissions(['notifications'])
  await page.addInitScript((address) => {
    const held = (): PushSubscription | null => {
      const { endpoint, key } = JSON.parse(localStorage.getItem('push') ?? '{}')
      return endpoint && ({
        endpoint, key,
        toJSON: () => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'secret-of-the-phone-22' } }),
        unsubscribe: async () => (localStorage.removeItem('push'), true),
      } as unknown as PushSubscription)
    }
    PushManager.prototype.getSubscription = async () => held()
    PushManager.prototype.subscribe = async (options) => {
      const key = options!.applicationServerKey as string
      const old = held() as unknown as { key: string } | null
      if (old && old.key !== key) throw new DOMException('Another key', 'InvalidStateError')
      if (!old) localStorage.setItem('push', JSON.stringify({ endpoint: localStorage.getItem('address') ?? address, key }))
      return held()!
    }
  }, address)
  await page.goto(`${url}varsler`)
  await expect(off(page)).toBeFocused()
}

/** The number of the row each save was given, in order. */
function rowsOf(page: Page) {
  const rows: Promise<string>[] = []
  page.on('response', (answer) => answer.request().method() === 'POST' && rows.push(answer.text().then(rowIn)))
  return () => Promise.all(rows)
}
const rowIn = (answer: string) => answer.match(/"k":\["id"\],"v":\[\{"t":0,"s":(\d+)\}/)![1]

test('one tap turns alerts on, and they are on after a reload; two phones are two', async ({ page, barn, browser, keyPair, request }) => {
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text().catch(() => '')))
  const rows = rowsOf(page)
  const questions = asksFor(page, '/_serverFn/')
  await openAlerts(page, barn.url)
  await expect(button(page)).toHaveText('Slå på varsler')
  expect(await button(page).boundingBox()).toMatchObject({ x: 16, y: 184, width: 358, height: 56 })
  await expect(page.locator('body')).toContainText('når det ikke har kommet bilder på en stund, og ett når de er tilbake.')
  await expectGoodPage(page)

  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  expect(questions, 'a page that opens asks nothing, so that the database can sleep').toEqual([])
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(button(page)).toHaveText('Slår på')
  await page.keyboard.press('Enter') // sends nothing more
  await expectGoodPage(page)
  const place = await off(page).boundingBox()
  const saved = page.waitForRequest((sent) => sent.method() === 'POST')
  answer()
  await expect(on(page), 'the button is gone, so the heading has the focus').toBeFocused(inTime)
  await expect(button(page)).toHaveCount(0)
  expect(await on(page).boundingBox()).toEqual(place)
  await expectGoodPage(page)
  await page.reload()
  await expect(on(page)).toBeFocused()
  expect(await rows()).toEqual(['1'])
  expect(questions, 'the key and one save').toHaveLength(2)

  const other = await browser.newContext()
  await other.request.post(barn.url, { form: { code: CODE } })
  const second = await other.newPage()
  const secondRows = rowsOf(second)
  await openAlerts(second, barn.url, 'https://push.example/second-phone')
  await button(second).click()
  await expect(on(second)).toBeVisible(inTime)
  expect(await secondRows()).toEqual(['2'])
  await other.close()

  // The same question from a phone with the code, and from a stranger.
  const sent = await saved
  const question = { method: 'POST', headers: await sent.allHeaders(), body: sent.postData()! }
  delete question.headers.cookie
  expect(await page.evaluate(([url, question]) => fetch(url, question).then(({ status }) => status), [sent.url(), question] as const)).toBe(200)
  expect((await request.post(sent.url(), { headers: question.headers, data: question.body })).status()).toBe(401)
  expect((await request.get(`${barn.url}sw.js`)).status(), 'outside the door, for a phone with an old code').toBe(200)

  const got = (await Promise.all(answers)).join()
  expect(got).toContain(keyPair.public)
  expect(got.includes(keyPair.private), 'the private key got out').toBe(false)
  for (const secret of [keyPair.public, keyPair.private, 'push.example', 'secret-of-the-phone']) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
})

test('refused, or no answer in 10 seconds, says so, and the same button then stores the same phone', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await openAlerts(page, barn.url)
  await page.route('**/_serverFn/**', (route) => route.abort())
  await button(page).tap()
  await expect(page.getByRole('status')).toHaveText(NO_CONTACT)
  await expect(off(page)).toBeVisible()
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  let first = ''
  await page.route('**/_serverFn/**', async (route) => {
    if (route.request().method() === 'GET') return route.continue()
    first = rowIn(await (await route.fetch()).text()) // stored, but the phone never hears it
  })
  const tapped = Date.now()
  await button(page).tap()
  await expect(page.getByRole('status')).toHaveText('')
  await expect(page.getByRole('status')).toHaveText(NO_CONTACT, inTime)
  expect(Date.now() - tapped).toBeGreaterThan(9_500)
  await page.reload()
  await expect(off(page), 'the phone has a subscription, but no word from the app').toBeVisible()

  await page.unroute('**/_serverFn/**')
  const rows = rowsOf(page)
  await button(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  expect(await rows()).toEqual([first])
})

test('a subscription from an earlier key pair gives way to a new one', async ({ page, barn }) => {
  await openAlerts(page, barn.url)
  await page.evaluate(() => localStorage.setItem('push', JSON.stringify({ endpoint: 'https://push.example/old', key: 'old' })))
  const saved = page.waitForRequest((sent) => sent.method() === 'POST')
  await button(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  expect((await saved).postData()).toContain('push.example/first-phone')
})

test('only a push address is stored', async ({ page, barn, keyPair }) => {
  await openAlerts(page, barn.url)
  const tryAddress = async (address: string) => {
    await page.evaluate((address) => (localStorage.clear(), localStorage.setItem('address', address)), address)
    await page.reload()
    await button(page).tap()
  }
  for (const address of ['http://push.example/a', 'http://127.0.0.1.push.example/a', 'http://localhost/a', 'file:///a', 'a']) {
    await tryAddress(address)
    await expect(page.getByRole('status'), address).toHaveText(NO_CONTACT)
  }
  // An address in a list reads as text to the browser's own checks.
  await page.evaluate((key) => localStorage.setItem('push', JSON.stringify({ endpoint: ['https://push.example/a'], key })), keyPair.public)
  await page.reload()
  await button(page).tap()
  await expect(page.getByRole('status'), 'a list').toHaveText(NO_CONTACT, inTime)
  await tryAddress('http://127.0.0.1:1/a')
  await expect(on(page)).toBeVisible(inTime)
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
    test('only turning alerts on fails, and the log says why without a secret', async ({ page, barn }) => {
      await openAlerts(page, barn.url)
      await button(page).tap()
      await expect(page.getByRole('status')).toHaveText(NO_CONTACT, inTime)
      await expect(off(page)).toBeVisible()
      await expect(button(page)).toHaveText('Slå på varsler')
      expect(barn.log()).toContain(why)
      for (const secret of [pair.public, pair.private, another.private, 'push.example', 'hemmelig', 'base.invalid']) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
      for (const path of ['', 'natta', 'tall']) {
        await page.goto(barn.url + path)
        await expect(page.getByText('Venter på det første bildet')).toBeVisible()
      }
    })
  })
}
