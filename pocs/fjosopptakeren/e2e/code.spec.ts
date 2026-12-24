import { scryptSync } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { CODE, expectGoodPage, KEY, shownBytes, takeUp, test } from './barn'

test.use({ letIn: false, timezoneId: 'Pacific/Auckland' })

const field = (page: Page) => page.getByLabel('Gårdskode')
const button = (page: Page) => page.getByRole('button')
const message = (page: Page) => page.locator('.code').getByRole('status')
const HINT = 'Du skriver den bare én gang her.'
const CHANGED = 'Koden er byttet. Skriv den nye.'
const NO_ANSWER = 'Får ikke kontakt. Prøv igjen.'
/** The login a stranger can make from a guessed code. If it opened the door, guesses would go past the count. */
const guessedLogin = (salt = 'fjosopptakeren') => `fjosopptakeren=${scryptSync(CODE, salt, 32).toString('hex')}`

async function give(page: Page, code: string) {
  await field(page).fill(code)
  await button(page).tap()
}

/** Where «Åpne» is at each width, the same in every state. 180 and 195 px are 360 and 390 px phones with their text at 200 %. */
async function expectButtonInPlace(page: Page) {
  for (const [width, y] of [[180, 385.6], [195, 365.6], [320, 345.6], [390, 328.6]]) {
    await page.setViewportSize({ width, height: 844 })
    expect((await button(page).boundingBox())!.y, `${width} px`).toBeCloseTo(y, 0)
  }
}

test('without the code every address shows only the code page, and a picture or a data call gives nothing', async ({ page, barn, browser, playwright }) => {
  const other = await browser.newContext()
  await other.request.post(barn.url, { form: { code: CODE } })
  const inside = await other.newPage()
  // The addresses of a picture and a data call, as a phone that is let in sees them.
  await barn.upload(inside, '#345')
  const asked = ['/bilde/', '/_serverFn/'].map((part) => inside.waitForResponse((answer) => answer.url().includes(part)))
  await inside.goto(barn.url)
  const answers = await Promise.all(asked)
  expect(answers.map((answer) => answer.status())).toEqual([200, 200])
  expect(answers[0].headers()['cache-control'], 'the phone keeps no picture').toBe('private, no-store')
  // «Tall for 7 dager» has its own question, at its own address.
  const numbers = inside.waitForResponse((answer) => answer.url().includes('/_serverFn/') && answer.url() !== answers[1].url())
  await inside.goto(`${barn.url}tall`)
  answers.push(await numbers)
  expect(answers[2].status()).toBe(200)

  for (const cookie of [undefined, 'fjosopptakeren=made-up', guessedLogin()]) {
    const stranger = await playwright.request.newContext()
    for (const answer of answers) {
      for (const accept of ['*/*', 'text/html']) {
        const got = await stranger.fetch(answer.url(), { headers: { ...answer.request().headers(), accept, ...(cookie && { cookie }) } })
        expect([got.status(), await got.text()], answer.url()).toEqual([401, ''])
      }
      const tried = await stranger.post(answer.url(), { form: { code: CODE }, headers: { cookie: cookie ?? '' }, maxRedirects: 0 })
      expect([tried.status(), await tried.text(), tried.headers()['set-cookie']], `a try at ${answer.url()}`).toEqual([401, '', undefined])
    }
    for (const method of ['HEAD', 'PUT', 'DELETE', 'OPTIONS']) expect((await stranger.fetch(barn.url, { method, headers: { cookie: '' } })).status(), method).toBe(401)
    for (const file of ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']) expect((await stranger.get(barn.url + file)).status(), file).toBe(200)
    await stranger.dispose()
  }

  for (const path of ['', 'natta', 'tall', 'merkinger', 'finnes-ikke?a=1', 'bilde']) {
    await page.goto(barn.url + path)
    await expect(field(page)).toBeVisible()
    expect(page.url()).toBe(barn.url + path)
    expect(await page.locator('body').innerText()).toMatch(/^Fjøset\s+Gårdskode\s+Du skriver den bare én gang her\.\s+Åpne$/)
  }
  await expect(page).toHaveTitle('Fjøset')

  const [{ name, value }] = await other.cookies()
  const [, data] = answers
  const elsewhere = await page.request.get(data.url(), { headers: { ...data.request().headers(), cookie: `${name}=${value}`, 'sec-fetch-site': 'cross-site' } })
  expect(elsewhere.status(), 'another site can’t ask with the phone’s login').toBe(403)
  const huge = await page.request.post(barn.url, { form: { code: 'x'.repeat(100_000) } })
  expect([huge.status(), await huge.text()], 'far more than a code').toEqual([413, ''])
})

test('a phone let in meanwhile, in another tab, gets the page whatever it types', async ({ page, barn, context }) => {
  await page.goto(barn.url)
  const other = await context.newPage()
  await other.goto(barn.url)
  await give(other, CODE)
  await expect(other.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await give(page, 'feil-kode')
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
})

test('the right code opens the page asked for, once per phone for over 90 days, and is found nowhere', async ({ page, barn, browser, context }) => {
  const sent: Promise<string>[] = []
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(request.url()))
  page.on('response', (answer) => sent.push(Promise.all([answer.text().catch(() => ''), answer.allHeaders()]).then((all) => JSON.stringify(all))))
  await page.goto(`${barn.url}finnes-ikke?a=1#x`)
  await expectGoodPage(page)

  let tries = 0
  page.on('request', (request) => (tries += Number(request.method() === 'POST')))
  await button(page).tap()
  await expect(field(page), 'an empty field is no try').toBeFocused()
  await expect(button(page)).toHaveText('Åpne')
  expect(tries).toBe(0)

  await field(page).fill(` ${CODE} `)
  await field(page).press('Enter')
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeFocused()
  expect(tries).toBe(1)
  expect(page.url()).toBe(`${barn.url}finnes-ikke?a=1`)

  const [cookie] = await context.cookies()
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' })
  expect(cookie.expires * 1000 - Date.now()).toBeGreaterThan(90 * 86_400_000)
  const later = await browser.newContext({ storageState: await context.storageState() }) // the phone's browser was closed meanwhile
  const again = await later.newPage()
  await again.goto(barn.url)
  await expect(again.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await later.close()

  const all = [...(await Promise.all(sent)), ...addresses, barn.log(), cookie.value].join()
  expect(all).toContain('Gårdskode')
  for (const secret of [KEY, CODE]) expect(all.includes(secret), 'a secret got out').toBe(false)
})

test('a wrong code says so without the page loading again, and lets nobody in', async ({ page, barn }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.method()))
  await page.goto(barn.url)
  await expectButtonInPlace(page)
  asked.length = 0
  const from = Date.now()
  await give(page, 'feil-kode')
  await expect(button(page)).toHaveText('Prøver')
  await expect(button(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(button(page)).toHaveCSS('background-color', 'rgb(58, 68, 59)')
  await expect(field(page)).toHaveJSProperty('readOnly', true)
  await expect(message(page)).toHaveText(HINT)
  await button(page).dispatchEvent('click') // tap() would wait for the button to be enabled
  await expect(button(page)).toHaveText('Åpne')
  expect(Date.now() - from, 'long enough to be seen').toBeGreaterThanOrEqual(600)
  expect(asked, 'one try, and no new page').toEqual(['POST'])
  await expect(field(page)).toHaveValue('feil-kode')
  await expect(field(page)).toBeFocused()
  await expect(message(page)).toHaveText('Feil kode. Prøv igjen.')
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page)).toHaveCSS('border-width', '2px')
  await expectButtonInPlace(page)
  await expectGoodPage(page)
  expect(await page.context().cookies()).toEqual([])
})

test.describe('at 03:12:20', () => {
  test.beforeEach(({ barn }) => barn.setClock('2027-04-07T01:12:20+00:00'))
  test('the tenth wrong code is refused until a time, and then the right one is too, but a phone let in notices nothing', async ({ page, barn, browser, request }) => {
    const inside = await (await browser.newContext()).newPage()
    await inside.context().request.post(barn.url, { form: { code: CODE } })
    await inside.goto(barn.url)
    await expect(inside.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()

    await page.goto(barn.url)
    const answers = await Promise.all(Array.from({ length: 20 }, async () => (await request.post(barn.url, { form: { code: 'feil-kode' } })).text()))
    const said = (words: string) => answers.filter((answer) => answer.includes(words)).length
    const refusal = 'For mange forsøk. Prøv igjen etter 03:23.'
    expect([said('Feil kode'), said(refusal)], '20 at the same moment').toEqual([9, 11])

    barn.setClock('2027-04-07T01:22:19+00:00')
    await give(page, CODE)
    await expect(message(page)).toHaveText(refusal)
    await expect(field(page)).toHaveValue(CODE)
    await expect(field(page)).toHaveAttribute('aria-invalid', 'false')
    await expectButtonInPlace(page)
    await expectGoodPage(page)
    expect(await page.context().cookies()).toEqual([])

    const picture = await barn.upload(inside, '#345')
    await expect(inside.getByRole('img')).toBeVisible({ timeout: 10_000 })
    expect((await shownBytes(inside)).equals(picture)).toBe(true)

    barn.setClock('2027-04-07T01:23:00+00:00')
    await give(page, CODE)
    await expect(page.getByRole('img')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  })
})

test('a new code takes the picture away from an open page, which says why, and only the new code opens it', async ({ page, barn, context }) => {
  await context.request.post(barn.url, { form: { code: CODE } })
  await page.goto(barn.url)
  await barn.upload(page, '#345')
  await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible({ timeout: 10_000 })
  const night = await context.newPage()
  await night.goto(`${barn.url}natta`)
  await expect(night.getByRole('img', { name: 'Bilde fra fjøset' })).toBeVisible()
  await night.evaluate(() => {
    const seen = window as unknown as { said: string }
    seen.said = ''
    new MutationObserver(() => (seen.said += document.body.innerText)).observe(document.body, { subtree: true, childList: true, characterData: true })
    addEventListener('pagehide', () => sessionStorage.setItem('said', `left ${seen.said}`))
  })

  await barn.changeCode('ny-kode-2027')
  await expect(message(page)).toHaveText(CHANGED, { timeout: 6_000 })
  await expect(page.getByRole('img')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  await expect(message(page).locator('svg')).toHaveCount(0)
  await expect(message(page).locator('span')).toHaveCSS('color', 'rgb(238, 241, 236)')
  await expectButtonInPlace(page)
  await expectGoodPage(page)

  // «Natta» asks nothing while he looks, so it gives way when the phone is taken up again.
  await expect(night.getByRole('img', { name: 'Bilde fra fjøset' })).toBeVisible()
  await takeUp(night)
  await expect(message(night)).toHaveText(CHANGED)
  expect(night.url()).toBe(`${barn.url}natta`)
  const said = await night.evaluate(() => sessionStorage.getItem('said'))
  expect(said).toContain('left')
  expect(said, 'a refusal is an answer').not.toContain('Får ikke kontakt')

  await give(page, CODE)
  await expect(message(page)).toHaveText('Feil kode. Prøv igjen.')
  await give(page, 'ny-kode-2027')
  await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible()
})

test('while the code page is slow to come, a refused page shows nothing, and it asks for it again when that came to nothing', async ({ page, barn, context }) => {
  test.setTimeout(90_000)
  await context.request.post(barn.url, { form: { code: CODE } })
  await page.goto(barn.url)
  await barn.upload(page, '#345')
  const picture = page.getByRole('img', { name: 'Siste bilde fra fjøset' })
  await expect(picture).toBeVisible({ timeout: 10_000 })
  const loads: (() => Promise<void>)[] = []
  await page.route(barn.url, (route) => { loads.push(() => (loads.length > 1 ? route.continue() : route.abort('aborted'))) }) // held, as on a weak line

  // The page tells by itself how much of it can be seen, since the browser answers no questions about it while a load is held.
  let seen = -1
  page.on('console', (said) => { if (said.text().startsWith('seen ')) seen = Number(said.text().slice(5)) })
  await page.evaluate(() => { setInterval(() => console.log(`seen ${[...document.querySelectorAll('main *')].filter((part) => part.checkVisibility()).length}`), 100) })
  await expect.poll(() => seen).toBeGreaterThan(0)

  await barn.changeCode('ny-kode-2027')
  await expect.poll(() => seen, { timeout: 6_000 }).toBe(0)
  await page.waitForTimeout(8_000) // the page has asked again meanwhile, and would say that it gets no answer
  expect([seen, loads.length], 'nothing to see, and one load at a time').toEqual([0, 1])

  await loads[0]() // stopped, so the old page is still there
  await expect.poll(() => loads.length, { timeout: 40_000 }).toBe(2)
  expect(seen).toBe(0)
  await loads[1]()
  await expect(message(page)).toHaveText(CHANGED)
})

test('a phone that opens the app with a login from the old code is told that the code is changed', async ({ page, barn, context, browser }) => {
  await context.request.post(barn.url, { form: { code: CODE } })
  await barn.changeCode('ny-kode-2027')
  for (const path of ['', 'natta', 'tall', 'merkinger']) {
    await page.goto(barn.url + path)
    await expect(message(page)).toHaveText(CHANGED)
  }
  const stranger = await (await browser.newContext()).newPage()
  await stranger.goto(barn.url)
  await expect(message(stranger)).toHaveText(HINT)

  await barn.changeCode('for-kort') // a setting that is wrong is no new code
  await page.reload()
  await expect(message(page)).toHaveText(NO_ANSWER)
})

test('the code page and the page behind it have the name, the icon and the way to open for the home screen', async ({ page, barn, context }) => {
  const expectApp = async () => {
    await expect(page).toHaveTitle('Fjøset')
    for (const [name, content] of [['apple-mobile-web-app-title', 'Fjøset'], ['apple-mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-status-bar-style', 'black-translucent']]) {
      await expect(page.locator(`meta[name=${name}]`)).toHaveAttribute('content', content)
    }
    const { icon, manifest, sizes } = await page.evaluate(async () => {
      const href = (rel: string) => document.querySelector<HTMLLinkElement>(`link[rel=${rel}]`)!.href
      const manifest = await (await fetch(href('manifest'))).json()
      const sizes = await Promise.all([href('apple-touch-icon'), ...manifest.icons.map((icon: { src: string }) => icon.src)].map(async (src) => {
        const [image, drawing] = [src, '/icon.svg'].map((src) => Object.assign(new Image(), { src }))
        await Promise.all([image.decode(), drawing.decode()])
        const size = image.naturalWidth
        const [mine, right] = [image, drawing].map((picture) => {
          const pen = new OffscreenCanvas(size, size).getContext('2d')!
          pen.drawImage(picture, 0, 0, size, size)
          return pen.getImageData(0, 0, size, size).data
        })
        return `${size}x${image.naturalHeight}${mine.some((value, i) => Math.abs(value - right[i]) > 60) ? ', not as icon.svg' : ''}`
      }))
      return { icon: href('icon'), manifest, sizes }
    })
    expect(icon).toBe(`${barn.url}icon.svg`)
    expect(manifest).toMatchObject({ name: 'Fjøset', short_name: 'Fjøset', start_url: '/', display: 'standalone', background_color: '#111412', theme_color: '#111412' })
    expect(sizes).toEqual(['180x180', '192x192', '512x512'])
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(sizes.slice(1))
    for (const { purpose } of manifest.icons) expect(purpose, 'Android rounds it too').toBe('any maskable')
  }
  await page.goto(barn.url)
  await expect(field(page)).toBeVisible()
  await expectApp()
  await context.request.post(barn.url, { form: { code: CODE } })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await expectApp()
})

test('without an answer the door stays shut within 7 seconds, and what was typed is still there', async ({ page, barn }) => {
  const expectNoAnswer = async () => {
    await expect(message(page)).toHaveText(HINT) // while it is checked
    await expect(message(page)).toHaveText(NO_ANSWER, { timeout: 7_000 })
    await expect(field(page)).toHaveValue(CODE)
    await expect(field(page)).toHaveAttribute('aria-invalid', 'false')
    expect(await page.context().cookies()).toEqual([])
  }
  await page.goto(`${barn.url}natta`)
  barn.silence()
  await give(page, CODE)
  await expectNoAnswer()
  await expectButtonInPlace(page)
  await expectGoodPage(page)
  expect(barn.log()).toContain('TimeoutError')
  for (const secret of [KEY, CODE]) expect(barn.log()).not.toContain(secret)
  barn.wake()

  await page.context().setOffline(true)
  await button(page).tap()
  await expectNoAnswer()
  await page.context().setOffline(false)
  await page.route('**/*', () => {}) // a link that swallows everything
  await button(page).tap()
  await expectNoAnswer()
  await page.unroute('**/*')

  await button(page).tap()
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeFocused()
})

test('the form works without the script too, and never puts the code in an address', async ({ browser, barn }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false, isMobile: true, hasTouch: true })).newPage()
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(request.url()))
  await page.goto(`${barn.url}finnes-ikke?a=1`)
  await give(page, 'feil-kode')
  await expect(message(page)).toHaveText('Feil kode. Prøv igjen.')
  await expect(field(page)).toHaveValue('')
  await give(page, CODE)
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
  expect(page.url()).toBe(`${barn.url}finnes-ikke?a=1`)
  expect(addresses.join()).not.toMatch(/kode|lam-eksempel/)
})

test('a browser that refuses to store anything gets in too', async ({ page, barn }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('refused') } }))
  await page.goto(barn.url)
  await give(page, CODE)
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
})

test('the opened page leaves the focus where the farmer has moved it meanwhile', async ({ page, barn }) => {
  await page.goto(barn.url)
  let wake = () => {}
  const awake = new Promise<void>((done) => (wake = done))
  await page.route('**/*.js', async (route) => { await awake; await route.continue() }) // a slow link
  await give(page, CODE)
  const night = page.getByRole('link', { name: 'Se natta' })
  await night.focus()
  wake()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('opened'))).toBeNull()
  await expect(night).toBeFocused()
})

test.describe('without the receiver’s key', () => {
  test.use({ appKey: '' })
  test('the door stays shut, also for a login made without it, and only the log says why', async ({ page, barn, request }) => {
    for (const cookie of ['', 'fjosopptakeren=', ...['fjosopptakeren', 'fjosopptakeren ', 'fjosopptakeren null'].map(guessedLogin)]) {
      expect((await request.get(barn.url, { headers: { cookie } })).status(), cookie).toBe(401)
    }
    await page.goto(barn.url)
    await expect(message(page)).toHaveText(NO_ANSWER)
    expect(barn.log()).toContain('RECEIVER_KEY must be set')
    await give(page, CODE)
    await expect(button(page)).toHaveText('Prøver')
    await expect(button(page)).toHaveText('Åpne')
    await expect(message(page)).toHaveText(NO_ANSWER)
    expect(await page.context().cookies()).toEqual([])
  })
})

for (const farmCode of ['', 'for-kort', 'for-lang'.repeat(26)]) {
  test.describe(`with a FARM_CODE of ${farmCode.length} characters`, () => {
    test.use({ farmCode })
    test('the door stays shut, and only the log says why', async ({ page, barn }) => {
      await page.goto(barn.url)
      await expect(message(page)).toHaveText(NO_ANSWER)
      await expectButtonInPlace(page)
      await expectGoodPage(page)
      await give(page, farmCode || CODE)
      await expect(message(page)).toHaveText(NO_ANSWER)
      expect(await page.context().cookies()).toEqual([])
      expect(await page.evaluate(async () => (await fetch('/bilde/unknown')).status)).toBe(401)
      expect(barn.log()).toContain('FARM_CODE must be set')
      if (farmCode) expect(barn.log()).not.toContain(farmCode)
    })
  })
}

test('«Åpne» is where the sketch has it, also on a phone on its side', async ({ page, barn }) => {
  await page.goto(barn.url)
  for (const [width, height, y] of [[390, 844, 328.6], [1440, 900, 417.6], [844, 390, 280.6], [667, 375, 280.6]]) {
    await page.setViewportSize({ width, height })
    const box = (await button(page).boundingBox())!
    expect(box.y, `${width} × ${height}`).toBeCloseTo(y, 0)
    expect(box).toMatchObject({ height: 56, width: Math.min(width, 390) - 32 })
    await expect(button(page)).toBeInViewport({ ratio: 1 })
  }
})
