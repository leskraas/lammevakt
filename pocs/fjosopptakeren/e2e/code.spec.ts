import { expect, type Page } from '@playwright/test'
import { CODE, expectGoodPage, KEY, test } from './barn'

test.use({ letIn: false, timezoneId: 'Pacific/Auckland' })

const field = (page: Page) => page.getByLabel('Gårdskode')
const button = (page: Page) => page.getByRole('button')
const message = (page: Page) => page.getByRole('status')
const HINT = 'Du skriver den bare én gang her.'
const NO_ANSWER = 'Får ikke kontakt. Prøv igjen.'

async function give(page: Page, code: string) {
  await field(page).fill(code)
  await button(page).tap()
}

/** Where «Åpne» is at each width, the same in every state. 195 px is the phone with its text at 200 %. */
async function expectButtonInPlace(page: Page) {
  for (const [width, y] of [[195, 365.6], [320, 345.6], [390, 328.6]]) {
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

  for (const cookie of [undefined, 'fjosopptakeren=made-up']) {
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
    expect((await stranger.get(`${barn.url}icon.svg`)).status()).toBe(200)
    await stranger.dispose()
  }

  for (const path of ['', 'natta', 'tall', 'finnes-ikke?a=1', 'bilde']) {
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
  for (const code of ['feil-kode', '']) {
    await context.clearCookies()
    await page.goto(barn.url)
    const other = await context.newPage()
    await other.goto(barn.url)
    await give(other, CODE)
    await expect(other.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
    await give(page, code)
    await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
    await other.close()
  }
})

test('the right code opens the page asked for, once per phone for over 90 days, and is found nowhere', async ({ page, barn, browser, context }) => {
  const sent: Promise<string>[] = []
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(request.url()))
  page.on('response', (answer) => sent.push(Promise.all([answer.text().catch(() => ''), answer.allHeaders()]).then((all) => JSON.stringify(all))))
  await page.goto(`${barn.url}finnes-ikke?a=1`)
  await expectGoodPage(page)

  await field(page).fill(` ${CODE} `)
  await field(page).press('Enter')
  await expect(page.getByRole('heading', { name: 'Siden finnes ikke' })).toBeVisible()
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

test('a wrong code says so and lets nobody in', async ({ page, barn }) => {
  await page.goto(barn.url)
  await expectButtonInPlace(page)
  await give(page, 'feil-kode')
  await expect(message(page)).toHaveText('Feil kode. Prøv igjen.')
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page)).toHaveCSS('border-width', '2px')
  await expectButtonInPlace(page)
  await expectGoodPage(page)
  expect(await page.context().cookies()).toEqual([])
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
