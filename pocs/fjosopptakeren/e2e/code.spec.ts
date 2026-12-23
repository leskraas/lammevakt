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

test('without the code every address shows only the code page, and a picture or a data call gives nothing', async ({ page, barn, browser, playwright }) => {
  // The addresses of a picture and a data call, as a phone that is let in sees them.
  const other = await browser.newContext()
  await other.request.post(barn.url, { form: { code: CODE } })
  const inside = await other.newPage()
  await barn.upload(inside, '#345')
  const asked = ['/bilde/', '/_serverFn/'].map((part) => inside.waitForResponse((answer) => answer.url().includes(part)))
  await inside.goto(barn.url)
  const answers = await Promise.all(asked)
  expect(answers.map((answer) => answer.status())).toEqual([200, 200])
  expect(answers[0].headers()['cache-control'], 'the phone keeps no picture').toBe('private, no-store')

  for (const cookie of [undefined, 'fjosopptakeren=made-up']) {
    const stranger = await playwright.request.newContext()
    for (const answer of answers) {
      for (const accept of ['*/*', 'text/html']) {
        const got = await stranger.fetch(answer.url(), { headers: { ...answer.request().headers(), accept, ...(cookie && { cookie }) } })
        expect([got.status(), await got.text()], answer.url()).toEqual([401, ''])
      }
    }
    for (const method of ['HEAD', 'PUT', 'DELETE', 'OPTIONS']) expect((await stranger.fetch(barn.url, { method, headers: { cookie: '' } })).status(), method).toBe(401)
    expect((await stranger.get(`${barn.url}icon.svg`)).status()).toBe(200)
    await stranger.dispose()
  }

  for (const path of ['', 'finnes-ikke?a=1', 'bilde']) {
    await page.goto(barn.url + path)
    await expect(field(page)).toBeVisible()
    expect(page.url()).toBe(barn.url + path)
    expect(await page.locator('body').innerText()).toMatch(/^Fjøset\s+Gårdskode\s+Du skriver den bare én gang her\.\s+Åpne$/)
  }
  await expect(page).toHaveTitle('Fjøset')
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
  // 195 px is the phone with its text at 200 %.
  const tops = async () => {
    const all: number[] = []
    for (const width of [195, 320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      all.push((await button(page).boundingBox())!.y)
    }
    return all
  }
  const before = await tops()
  await give(page, 'feil-kode')
  await expect(message(page)).toHaveText('Feil kode. Prøv igjen.')
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(field(page)).toHaveCSS('border-width', '2px')
  expect(await tops()).toEqual(before)
  await expectGoodPage(page)
  expect(await page.context().cookies()).toEqual([])
})

for (const farmCode of ['', 'for-kort']) {
  test.describe(`with FARM_CODE set to «${farmCode}»`, () => {
    test.use({ farmCode })
    test('the door stays shut, and only the log says why', async ({ page, barn }) => {
      await page.goto(barn.url)
      await expect(message(page)).toHaveText(NO_ANSWER)
      await give(page, farmCode || CODE)
      await expect(message(page)).toHaveText(NO_ANSWER)
      expect(await page.context().cookies()).toEqual([])
      expect(await page.evaluate(async () => (await fetch('/bilde/unknown')).status)).toBe(401)
      expect(barn.log()).toContain('FARM_CODE must be set')
      expect(barn.log()).not.toContain('for-kort')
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
