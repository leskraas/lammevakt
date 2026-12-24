import { devices, expect, type Browser, type Page } from '@playwright/test'
import { asksFor, CODE, expectGoodPage, KEY, test, type Barn } from './barn'

const status = (page: Page) => page.locator('.where').getByRole('status')
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const next = (page: Page) => page.getByRole('link', { name: 'Neste' }).click()

/** At most 90 words on a screen (docs/design/README.md). */
async function expectFewWords(page: Page) {
  const words = (await page.locator('main').innerText()).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word))
  expect(words.length, words.join(' ')).toBeLessThanOrEqual(90)
}

/** Copies each value in the step, and gives the names of the fields with what the clipboard then holds. */
async function copyAll(page: Page) {
  const copied: Record<string, string> = {}
  for (const row of await page.locator('.value').all()) {
    const [name, value] = await row.locator('p').allInnerTexts()
    const button = row.getByRole('button')
    await expect(button).toHaveAccessibleName(`Kopier ${name}`)
    const room = await button.boundingBox()
    expect(room!.height).toBeGreaterThanOrEqual(48)
    await button.click()
    await expect(button).toHaveText('Kopiert')
    await expect(row.getByRole('status')).toHaveText('Kopiert')
    expect(await button.boundingBox(), 'in the same room').toEqual(room)
    copied[name] = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied[name], 'what is shown is what is copied').toBe(value)
  }
  return copied
}

/** A PC that has never been here: it types the address and the farm's code. `held`: how each answer with the account's password may be kept, from the start. */
async function openOnPc(browser: Browser, address: string) {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], viewport: { width: 1440, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  const held: string[] = []
  page.on('response', async (answer) => {
    if ((await answer.text().catch(() => '')).includes('made-up')) held.push(answer.headers()['cache-control'])
  })
  await page.goto(address)
  await page.getByRole('textbox').fill(CODE)
  await page.getByRole('button', { name: 'Åpne' }).click()
  await expect(title(page)).toHaveText('Posisjon: hele bingen i bildet')
  return { page, held }
}

const setup = async (page: Page, barn: Barn) => (await (await page.request.get(`${barn.receiver}/cameras/cam-1/setup`, { headers: { authorization: `Bearer ${KEY}` } })).json()).ftp

test('from the phone’s address, through every step on the PC, to the first picture on both without a reload', async ({ page: phone, barn, browser }) => {
  test.setTimeout(180_000)
  await phone.goto(`${barn.url}kamera`)
  await phone.getByRole('link', { name: 'Bruk en PC' }).tap()
  await expect(title(phone)).toHaveText('Bruk en PC')
  const address = await phone.locator('.address').innerText()
  expect(address).toBe(`${new URL(barn.url).host}/kamera/pc`)
  await expect(phone.locator('.address')).toHaveCSS('font-size', '28px')
  await expect(phone.getByText('Skriv gårdskoden der.')).toBeVisible()
  await expect(status(phone)).toHaveText('Kameraet har ikke logget inn ennå')
  await expectFewWords(phone)
  await expectGoodPage(phone)

  const { page: pc, held } = await openOnPc(browser, `http://${address}`)
  const nav = async () => {
    const places = await pc.locator('.step-nav > *').evaluateAll((all) => all.map((part) => part.getBoundingClientRect().toJSON()))
    return places.map(({ x, y, width }) => [x, y, width])
  }
  const isGood = async (n: number, name: string) => {
    await expect(pc.getByText(`Steg ${n} av 5`)).toBeVisible()
    await expect(title(pc)).toHaveText(name)
    await expectFewWords(pc)
    await expectGoodPage(pc)
    await pc.setViewportSize({ width: 1440, height: 844 })
    expect((await pc.locator('main').boundingBox())!.width).toBe(600)
  }

  await isGood(1, 'Posisjon: hele bingen i bildet')
  await expect(pc.getByText('Ingen av stegene er prøvd på et ekte SD4 ennå. Vi spør aldri om passordet til kameraet.')).toBeVisible()
  expect(await copyAll(pc)).toEqual({ Preset: 'binge' })
  const places = await nav()
  await pc.waitForTimeout(500)
  expect(held, 'no account before its step').toEqual([])

  await next(pc)
  await expect(title(pc)).toBeFocused()
  const { port, user, password } = await setup(phone, barn)
  await expect(pc.locator('.value')).toHaveCount(5)
  expect(await copyAll(pc)).toEqual({ 'FTP server': 'ftp://127.0.0.1', Port: String(port), Mode: 'PASV', Username: user, Password: password })
  await expect(pc.getByText('Passordet kan bare brukes til å sende bilder til oss. Det er ikke kameraets eget.')).toBeVisible()
  await expect.poll(() => held).toEqual(['no-store'])
  await isGood(2, 'FTP: hvor bildene skal')
  expect(await nav()).toEqual(places)

  await next(pc)
  await isGood(3, 'Bevegelse, ikke mennesker')
  expect(await copyAll(pc)).toEqual({ Sensitivity: 'High', 'Trigger interval': '5s', 'Snap interval': '5s' })
  expect(await nav()).toEqual(places)

  await next(pc)
  await expect(pc.getByRole('button', { name: '15 sek', pressed: true })).toBeVisible()
  await isGood(4, 'Snapshot: hvor ofte')
  for (const [seconds, day, month] of [[15, 2, 60], [5, 6, 180], [10, 3, 90], [30, 1, 30]]) {
    await pc.getByRole('button', { name: `${seconds} sek`, exact: true }).click()
    await expect(pc.getByRole('button', { pressed: true })).toHaveText(`${seconds} sek`)
    await expect(pc.getByText(`Rundt ${day} GB i døgnet, ${month} GB på 30 dager. Et anslag.`)).toBeVisible()
    expect(await copyAll(pc)).toEqual({ 'Manual snap quality': 'Medium', 'Pictures save to': 'FTP', 'Capture interval': String(seconds) })
  }
  expect(await nav()).toEqual(places)

  await next(pc)
  await expect(status(pc)).toHaveText('Kameraet har ikke logget inn ennå')
  await expect(pc.getByText('Se etter skrivefeil i FTP server og Username. Mode skal være PASV, og Port 21.')).toBeVisible()
  await isGood(5, 'Se at det virker')
  expect(await nav()).toEqual(places.slice(0, 1))

  barn.send(await barn.draw(phone, '#345'))
  for (const page of [phone, pc]) {
    await expect(status(page)).toHaveText('Første bilde er kommet', { timeout: 15_000 })
    await expect(page.locator('.lv-img')).toHaveJSProperty('naturalHeight', 960)
    await expectFewWords(page)
  }
  await expect(pc.getByText('Se etter skrivefeil')).toHaveCount(0)
  await pc.getByRole('link', { name: 'Forrige' }).click()
  await expect(pc.getByRole('button', { pressed: true }), 'the choice is kept').toHaveText('30 sek')
  await pc.context().close()
})

test('the phone can read the steps too, and nobody without the code gets the account', async ({ page, barn, playwright }) => {
  await page.goto(`${barn.url}kamera/pc`)
  await page.getByRole('link', { name: 'Vis stegene her' }).tap()
  await expect(page.getByText('Steg 1 av 5')).toBeVisible()
  const asked = asksFor(page, '/_serverFn/')
  await page.getByRole('link', { name: 'Neste' }).tap()
  await expect(page.locator('.value')).toHaveCount(5)
  expect(asked).toHaveLength(1)
  const stranger = await playwright.request.newContext()
  const answer = await stranger.get(new URL(asked[0], barn.url).href)
  expect([answer.status(), await answer.text()]).toEqual([401, ''])
  await stranger.dispose()

  await page.goto(`${barn.url}kamera/pc?steg=4`)
  const tops = () => page.locator('.intervals button').evaluateAll((all) => new Set(all.map((button) => button.getBoundingClientRect().top)).size)
  expect(await tops(), 'four in a row').toBe(1)
  await page.setViewportSize({ width: 195, height: 844 })
  expect(await tops(), 'two and two with the text at 200 %').toBe(2)
})

test('without an answer the FTP step says so, and «Prøv igjen» gets the values', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.silence()
  await page.goto(`${barn.url}kamera/pc?steg=2`)
  await expect(page.getByText('Får ikke kontakt med Lammevakt')).toBeVisible({ timeout: 15_000 })
  await expectGoodPage(page)
  barn.wake()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(page.locator('.value')).toHaveCount(5)
  await expect(title(page)).toBeFocused()
})
