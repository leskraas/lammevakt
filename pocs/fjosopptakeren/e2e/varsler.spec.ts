import { expect, type Page } from '@playwright/test'
import { asksFor, expectAccessible, expectGoodPage, joinAs, makeKeyPair, takeUp } from './barn'
import { deliver, standInForPush, test } from './push'

test.use({ channel: 'chromium' }) // the headless shell always says no to notifications

const heading = (page: Page, says: string) => page.getByRole('heading', { name: says, exact: true })
const off = (page: Page) => heading(page, 'Varsler er av.')
const on = (page: Page) => heading(page, 'Varsler er på.')
const button = (page: Page, says: string) => page.getByRole('button', { name: says, exact: true })
const turnOn = (page: Page) => button(page, 'Slå på varsler')
const status = (page: Page) => page.getByRole('status')
const NO_CONTACT = 'Ikke slått på. Får ikke kontakt med Lammevakt.'
const inTime = { timeout: 15_000 } // the app has 10 seconds, and the first save starts the database
const mainPart = (page: Page) => page.locator('main')

async function openAlerts(page: Page, url: string) {
  await page.goto(`${url}varsler`)
  await expect(off(page)).toBeFocused()
}

/** The number of the row each save was given, in order. */
const rowIn = (answer: string) => answer.match(/"k":\["id"\],"v":\[\{"t":0,"s":(\d+)\}/)?.[1]
function rowsOf(page: Page) {
  const rows: Promise<string | undefined>[] = []
  page.on('response', (answer) => answer.request().method() === 'POST' && rows.push(answer.text().then(rowIn, () => undefined)))
  return async () => (await Promise.all(rows)).filter(Boolean)
}

test.describe('with a receiver that asks for alerts', () => {
  test.use({ alerts: true })

  test('one tap turns alerts on and sends a test, which says when it came; they are on after a reload; two phones are two', async ({ page, barn, push, browser, keyPair, request }) => {
    const answers: Promise<string>[] = []
    page.on('response', (answer) => answers.push(answer.text().catch(() => '')))
    const rows = rowsOf(page)
    const saves = asksFor(page, '/_serverFn/')
    const phone = push.phone()
    await standInForPush(page, [phone])
    await openAlerts(page, barn.url)
    await expect(mainPart(page)).toContainText('Slå dem på, så får denne telefonen ett varsel når det ikke har kommet bilder på 10 min, og ett når de er tilbake.')
    await expect(page.getByRole('button')).toHaveCount(1)
    await expectGoodPage(page)
    expect(saves, 'only the receiver is asked, for the limit, so that the database can sleep').toHaveLength(1)

    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route('**/_serverFn/**', async (route) => {
      await held
      await route.continue()
    })
    await turnOn(page).focus()
    await page.keyboard.press('Enter')
    await expect(button(page, 'Slår på')).toBeVisible()
    await page.keyboard.press('Enter') // sends nothing more
    await expectAccessible(page, 'while it turns them on')
    const saved = page.waitForRequest((sent) => sent.method() === 'POST' && !!sent.postData()?.includes(phone.subscription.auth))
    answer()
    await expect(on(page), 'the button is gone, so the heading has the focus').toBeFocused(inTime)
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt \d\d:\d\d$/)
    await expect(mainPart(page)).toContainText('Denne telefonen får ett varsel når det ikke har kommet bilder på 10 min, og ett når de er tilbake.')
    await expect(mainPart(page)).toContainText('iPhone: slipp Lammevakt gjennom under Fokus')
    await expect(page.getByRole('button')).toHaveText(['Prøv varselet', 'Slå av varsler'])
    await expectGoodPage(page)

    // What went to the push service, and what the phone shows.
    expect(phone.alerts).toEqual([{ title: 'Prøvevarsel', body: 'Varsler når fram til denne telefonen.', tag: 'test', open: '/', id: expect.any(String) }])
    expect(push.asked[0].headers).toMatchObject({ urgency: 'high', ttl: '3600', topic: 'test', 'content-encoding': 'aes128gcm' })
    await deliver(page, phone.alerts[0])
    await expect(status(page)).toHaveText(/^Prøvevarsel kom \d\d:\d\d$/)
    await expect(status(page).locator('.lv-tick')).toBeVisible()
    await expectGoodPage(page)

    await page.unroute('**/_serverFn/**')
    await page.reload()
    await expect(on(page)).toBeFocused(inTime)
    await expect(status(page), 'it still says so').toHaveText(/^Prøvevarsel kom/)
    expect(await rows()).toEqual(['1'])

    const other = await browser.newContext()
    await joinAs(other.request, barn.url, 'Kari')
    const second = await other.newPage()
    const secondRows = rowsOf(second)
    await standInForPush(second, [push.phone()])
    await openAlerts(second, barn.url)
    await turnOn(second).click()
    await expect(on(second)).toBeVisible(inTime)
    expect(await secondRows()).toEqual(['2'])
    await other.close()

    // The same question from a phone that is in, and from a stranger.
    const sent = await saved
    const question = { method: 'POST', headers: await sent.allHeaders(), body: sent.postData()! }
    delete question.headers.cookie
    expect(await page.evaluate(([url, question]) => fetch(url, question).then(({ status }) => status), [sent.url(), question] as const)).toBe(200)
    expect((await request.post(sent.url(), { headers: question.headers, data: question.body })).status()).toBe(401)
    expect((await request.get(`${barn.url}sw.js`)).status(), 'outside the door, for a phone with an old code').toBe(200)

    const got = (await Promise.all(answers)).join()
    expect(got).toContain(keyPair.public)
    expect(got.includes(keyPair.private), 'the private key got out').toBe(false)
    for (const secret of [keyPair.public, keyPair.private, phone.address, phone.subscription.auth, phone.subscription.p256dh]) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
  })

  test('the test alert says when it is not sent, and when it does not come', async ({ page, barn, push }) => {
    const phone = push.phone()
    await standInForPush(page, [phone])
    await openAlerts(page, barn.url)
    push.answer(phone, 503)
    await turnOn(page).tap()
    await expect(on(page), 'the phone is stored all the same').toBeVisible(inTime)
    await expect(status(page)).toHaveText('Ikke sendt. Får ikke kontakt med Lammevakt.')
    push.answer(phone, 201)
    await button(page, 'Prøv varselet').tap()
    await expect(status(page)).toHaveText('Sender prøvevarsel')
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt/, inTime)
    await page.evaluate(() => {
      const test = JSON.parse(localStorage.getItem('prøvevarsel')!)
      localStorage.setItem('prøvevarsel', JSON.stringify({ ...test, sentAt: test.sentAt - 31_000 }))
    })
    await takeUp(page)
    await expect(status(page)).toHaveText(/^Sendt \d\d:\d\d, men ikke kommet ennå\.$/)
    await expectGoodPage(page)
    await deliver(page, phone.alerts[0])
    await expect(status(page), 'late, but it came').toHaveText(/^Prøvevarsel kom/)
    expect(barn.log()).toMatch(/An alert is not sent: 127\.0\.0\.1:\d+ answered 503/)
  })

  test('turned off, the phone gets no more, also when one of the two has no contact', async ({ page, barn, push }) => {
    const phone = push.phone()
    await standInForPush(page, [phone])
    await openAlerts(page, barn.url)
    for (const isOffline of [false, true]) {
      await turnOn(page).tap()
      await expect(status(page)).toHaveText(/^Prøvevarsel sendt/, inTime)
      if (isOffline) await page.route('**/_serverFn/**', (route) => route.abort())
      await button(page, 'Slå av varsler').tap()
      await expect(off(page)).toBeFocused(inTime)
      await expect(status(page)).toHaveText('')
      await page.reload()
      await expect(off(page)).toBeVisible()
    }
  })

  test('when it can not be turned off, the page says that it is still on', async ({ page, barn, push }) => {
    await standInForPush(page, [push.phone()])
    await openAlerts(page, barn.url)
    await turnOn(page).tap()
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt/, inTime)
    await page.route('**/_serverFn/**', (route) => route.abort())
    await page.evaluate(() => {
      const held = PushManager.prototype.getSubscription
      PushManager.prototype.getSubscription = async function () {
        return Object.assign((await held.call(this))!, { unsubscribe: async () => false })
      }
    })
    await button(page, 'Slå av varsler').tap()
    await expect(status(page)).toHaveText('Ikke slått av. Får ikke kontakt med Lammevakt.', inTime)
    await expect(on(page)).toBeVisible()
  })

  test('a phone the app has lost gets a new subscription by itself, and asks nothing of the farmer', async ({ page, barn, push }) => {
    const [first, next] = [push.phone(), push.phone()]
    await standInForPush(page, [first, next])
    await openAlerts(page, barn.url)
    await turnOn(page).tap()
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt/, inTime)
    push.answer(first, 410) // the push service has ended it
    await button(page, 'Prøv varselet').tap()
    await expect.poll(() => next.alerts.length, inTime).toBe(1)
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt/)
    await expect(on(page)).toBeVisible()
    await page.reload()
    await expect(on(page)).toBeVisible(inTime)
    await expect(status(page)).toHaveText(/^Prøvevarsel sendt/)
  })
})

test('refused, or no answer in 10 seconds, says so, and the same button then stores the same phone', async ({ page, barn, push }) => {
  test.setTimeout(60_000)
  await standInForPush(page, [push.phone()])
  await openAlerts(page, barn.url)
  await page.route('**/_serverFn/**', (route) => route.abort())
  await turnOn(page).tap()
  await expect(status(page)).toHaveText(NO_CONTACT)
  await expect(off(page)).toBeVisible()
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  let first: string | undefined
  await page.route('**/_serverFn/**', async (route) => {
    if (route.request().method() === 'GET') return route.continue()
    first = rowIn(await (await route.fetch()).text()) // stored, but the phone never hears it
  })
  const tapped = Date.now()
  await turnOn(page).tap()
  await expect(status(page)).toHaveText('')
  await expect(status(page)).toHaveText(NO_CONTACT, inTime)
  expect(Date.now() - tapped).toBeGreaterThan(9_500)
  await page.reload()
  await expect(off(page), 'the phone has a subscription, but no word from the app').toBeVisible()

  await page.unroute('**/_serverFn/**')
  const rows = rowsOf(page)
  await turnOn(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  expect(first).toBeDefined()
  expect(await rows()).toEqual([first])
})

test('a subscription from an earlier key pair is off, and gives way to a new one', async ({ page, barn, push, keyPair }) => {
  const [old, fresh] = [push.phone(), push.phone()]
  const earlier = makeKeyPair().public
  await standInForPush(page, [old, fresh])
  await openAlerts(page, barn.url)
  await page.evaluate(([key, endpoint]) => {
    localStorage.setItem('push', JSON.stringify({ given: 0, key }))
    localStorage.setItem('given', '1')
    localStorage.setItem('varsler', endpoint)
    return navigator.serviceWorker.register('/sw.js')
  }, [earlier, old.address] as const)
  await page.reload()
  await expect(off(page), 'no alert would come').toBeVisible(inTime)
  const saved = page.waitForRequest((sent) => sent.method() === 'POST' && !!sent.postData()?.includes(fresh.subscription.auth))
  await turnOn(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  await saved
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('push')!).key)).toBe(keyPair.public)
})

test('no answer from the app leaves the last known state', async ({ page, barn, push }) => {
  await standInForPush(page, [push.phone()])
  await openAlerts(page, barn.url)
  await turnOn(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  await expect(status(page)).toHaveText(/^Prøvevarsel sendt/, inTime)
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.reload()
  await expect(on(page)).toBeVisible(inTime)
  await expect(mainPart(page), 'and not a limit it does not know').toContainText('når det ikke har kommet bilder på en stund, og ett')
})

test('a receiver that asks for no alerts yet: the page promises none', async ({ page, barn, push }) => {
  await standInForPush(page, [push.phone()])
  await openAlerts(page, barn.url)
  await expect(mainPart(page)).toContainText('Lammevakt varsler ikke ennå når bildene stopper. Maskinen som tar imot bildene, må settes opp først.')
  await expect(mainPart(page)).not.toContainText('ett varsel når')
  await expectGoodPage(page)
})

test('a phone that says no, and one that has shut them off', async ({ page, barn, push, browser }) => {
  await standInForPush(page, [push.phone()], 'default')
  await openAlerts(page, barn.url)
  await turnOn(page).tap()
  await expect(status(page)).toHaveText('Ikke slått på. Telefonen har ikke fått lov ennå.')
  await expect(turnOn(page)).toBeVisible()

  const blocked = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await joinAs(blocked.request, barn.url, 'Kari')
  const shut = await blocked.newPage()
  await standInForPush(shut, [push.phone()], 'denied')
  await openAlerts(shut, barn.url)
  await expect(mainPart(shut)).toContainText('Telefonen har sperret varsler fra Lammevakt.')
  await expect(shut.getByRole('listitem')).toHaveCount(3)
  await expect(shut.getByRole('button')).toHaveCount(0)
  await expectGoodPage(shut)
  await blocked.close()
})

for (const [what, version, standalone, says, steps] of [
  ['Safari on an iPhone', '17_4', false, 'iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.', 4],
  ['an iPhone from before web push', '16_3', false, 'iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.', 0],
  ['a browser without web push', undefined, undefined, 'Denne nettleseren kan ikke få varsler.', 0],
] as const) {
  test(`${what} says why no alert can come`, async ({ page, barn }) => {
    await page.addInitScript(([version, standalone]) => {
      delete (window as { PushManager?: unknown }).PushManager
      if (!version) return // it comes as null
      Object.defineProperty(navigator, 'standalone', { value: standalone })
      Object.defineProperty(navigator, 'userAgent', { value: `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1` })
    }, [version, standalone] as const)
    await openAlerts(page, barn.url)
    await expect(mainPart(page)).toContainText(says)
    await expect(page.getByRole('listitem')).toHaveCount(steps)
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(mainPart(page)).not.toContainText('Når du ikke hører varselet')
    await expectGoodPage(page)
  })
}

test('an alert always shows something, and a tap opens Lammevakt where the alert says', async ({ page, barn, push }) => {
  await standInForPush(page, [push.phone()])
  await openAlerts(page, barn.url)
  await turnOn(page).tap()
  await expect(on(page)).toBeVisible(inTime)
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, tag, lang }) => ({ title, body, tag, lang })))
  await deliver(page, { title: 'Ingen bilder siden 02:34', body: 'Grense 10 min uten bilder.', tag: 'pictures', open: '/' })
  await expect.poll(shown).toEqual([{ title: 'Ingen bilder siden 02:34', body: 'Grense 10 min uten bilder.', tag: 'pictures', lang: 'nb' }])
  await deliver(page, 'not JSON')
  await expect.poll(shown).toEqual([{ title: 'Lammevakt', body: 'Åpne Lammevakt og se fjøset.', tag: 'pictures', lang: 'nb' }])

  const tap = async (open: string) => {
    await deliver(page, { title: `To ${open}`, body: 'B', tag: 'pictures', open })
    await expect.poll(async () => (await shown()).map(({ title }) => title)).toEqual([`To ${open}`])
    await page.context().serviceWorkers()[0].evaluate(async () => {
      const [notification] = await (self as unknown as { registration: ServiceWorkerRegistration }).registration.getNotifications()
      self.dispatchEvent(new (self as any).NotificationEvent('notificationclick', { notification }))
    })
  }
  await tap('/')
  await expect(page).toHaveURL(barn.url)
  await page.goto(`${barn.url}varsler`)
  await tap('//elsewhere.example/')
  await expect(page, 'only our own pages').toHaveURL(barn.url)
})

test('only a push address is stored', async ({ page, barn, push }) => {
  const phone = push.phone()
  await standInForPush(page, [phone])
  await openAlerts(page, barn.url)
  // The browser's part is ours, so it can give the app anything.
  const tryAddress = async (address: unknown) => {
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.evaluate((address) => {
      const subscribe = PushManager.prototype.subscribe
      PushManager.prototype.subscribe = async function (options) {
        const held = await subscribe.call(this, options)
        return Object.assign(held, { toJSON: ((given) => () => ({ ...given, endpoint: address }))(held.toJSON()) }) as PushSubscription
      }
    }, address)
    await turnOn(page).tap()
  }
  for (const address of ['http://push.example/a', 'http://127.0.0.1.push.example/a', 'http://localhost/a', 'file:///a', 'a', ['https://push.example/a']]) {
    await tryAddress(address)
    await expect(status(page), String(address)).toHaveText(NO_CONTACT, inTime)
  }
  await page.reload()
  await turnOn(page).tap()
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
    test('only turning alerts on fails, and the log says why without a secret', async ({ page, barn, push }) => {
      const phone = push.phone()
      await standInForPush(page, [phone])
      await openAlerts(page, barn.url)
      await turnOn(page).tap()
      await expect(status(page)).toHaveText(NO_CONTACT, inTime)
      await expect(off(page)).toBeVisible()
      await expect(turnOn(page)).toBeVisible()
      expect(barn.log()).toContain(why)
      for (const secret of [pair.public, pair.private, another.private, phone.address, 'hemmelig', 'base.invalid']) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
      for (const path of ['', 'natta', 'tall']) {
        await page.goto(barn.url + path)
        await expect(page.getByText(/Venter på det første bildet|Kameraet er ikke koblet til/).first()).toBeVisible()
      }
    })
  })
}
