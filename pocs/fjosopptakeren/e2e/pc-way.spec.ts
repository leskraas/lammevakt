import { devices, expect, type Browser, type Page } from '@playwright/test'
import { asksFor, downloadsOf, expectAccessible, expectGoodPage, KEY, test, type Barn } from './barn'

const status = (page: Page) => page.locator('.lv-far [role=status] b')
const values = (page: Page) => page.locator('.lv-step .lv-row')
const bar = (page: Page) => page.locator('.lv-foot nav')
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
  for (const row of await values(page).all()) {
    const [value, name] = await Promise.all([row.locator('b').innerText(), row.locator('small').innerText()])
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

/** A PC that is in: the farmer has typed the address. `held`: how each answer with the account's password may be kept, from the start. */
async function openOnPc(browser: Browser, barn: Barn, address: string) {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], viewport: { width: 1440, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  const held: string[] = []
  page.on('response', async (answer) => {
    if ((await answer.text().catch(() => '')).includes('made-up')) held.push(answer.headers()['cache-control'])
  })
  await barn.join(context.request, 'Ola')
  await page.goto(address)
  await expect(title(page)).toHaveText('Posisjon: hele bingen i bildet')
  return { page, held }
}

/** What the farmer must see without scrolling ends above the bar with «Forrige». */
const isAboveBar = async (page: Page, what: string) => {
  const [part, foot] = await Promise.all([page.locator(what).boundingBox(), bar(page).boundingBox()])
  expect(part!.y + part!.height, what).toBeLessThanOrEqual(foot!.y)
}

const setup = async (page: Page, barn: Barn) => (await (await page.request.get(`${barn.receiver}/cameras/cam-1/setup`, { headers: { authorization: `Bearer ${KEY}` } })).json()).ftp

test('from the phone’s address, through every step on the PC, to the first picture on both without a reload', async ({ page: phone, barn, browser }) => {
  test.setTimeout(180_000)
  await phone.goto(`${barn.url}kamera`)
  await phone.getByRole('link', { name: 'Bruk en PC' }).tap()
  await expect(title(phone)).toHaveText('Bruk en PC')
  const address = await phone.locator('.lv-address').innerText()
  expect(address).toBe(`${new URL(barn.url).host}/kamera/pc`)
  await expect(phone.locator('.lv-address')).toHaveCSS('font-size', '22px')
  await expect(phone.getByText('Er den ikke med, slipper du den inn fra «Hvem er med» på Gården. Så kommer stegene ett for ett.')).toBeVisible()
  await expect(status(phone)).toHaveText('Kameraet har ikke logget inn ennå.')
  await expectFewWords(phone)
  await expectGoodPage(phone)

  const { page: pc, held } = await openOnPc(browser, barn, `http://${address}`)
  const nav = async () => {
    const places = await bar(pc).locator('> *').evaluateAll((all) => all.map((part) => part.getBoundingClientRect().toJSON()))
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
  await expect(pc.getByText('Trykk ikonet med tre streker under kameraet i Device List, så Setup.')).toBeVisible()
  await expect(title(pc)).toHaveAccessibleDescription('Steg 1 av 5')
  expect(await copyAll(pc)).toEqual({ Preset: 'binge' })
  const places = await nav()
  await pc.waitForTimeout(500)
  expect(held, 'no account before its step').toEqual([])

  await next(pc)
  await expect(title(pc)).toBeFocused()
  const { port, user, password } = await setup(phone, barn)
  await expect(values(pc)).toHaveCount(5)
  expect(await copyAll(pc)).toEqual({ 'FTP server': 'ftp://127.0.0.1', Port: String(port), Mode: 'PASV', Username: user, Password: password })
  await expect(pc.getByRole('button', { name: /^Kopiert/ }), 'only what the clipboard holds').toHaveCount(1)
  await expect(pc.getByText('Passordet kan bare brukes til å sende bilder til oss. Det er ikke kameraets eget.')).toBeVisible()
  await expect.poll(() => held).toEqual(['no-store'])
  await isGood(2, 'FTP: hvor bildene skal')
  expect(await nav()).toEqual(places)

  await next(pc)
  await isGood(3, 'Bevegelse, ikke mennesker')
  await expect(pc.getByText('Bruker du varsler eller opptak, spør oss først.')).toBeVisible()
  for (const name of ['Record', 'Take snapshot', 'Send email', 'Push message']) await expect(pc.getByText('Action: slå av').locator('b', { hasText: name })).toBeVisible()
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
  await pc.reload()
  await expect(pc.getByRole('button', { pressed: true }), 'a reload keeps the choice').toHaveText('30 sek')

  const downloads = await downloadsOf(pc)
  await next(pc)
  await expect(status(pc)).toHaveText('Kameraet har ikke logget inn ennå.')
  await expect(pc.getByText('Se etter skrivefeil i FTP server og Username. Mode skal være PASV, og Port 21.')).toBeVisible()
  await isGood(5, 'Se at det virker')
  expect(await nav()).toEqual(places.slice(0, 1))
  await pc.setViewportSize({ width: 1366, height: 625 }) // what a laptop's browser leaves for the page
  for (const what of ['.lv-far', '.lv-rows']) await isAboveBar(pc, what)
  await expectAccessible(pc, 'in a laptop’s window')
  if (process.env.SHOTS) await pc.screenshot({ path: `${process.env.SHOTS}/pc-lav-skjerm.png` })
  const list = await pc.locator('.lv-rows').boundingBox()
  barn.logIn('mistyped')
  await expect(status(pc)).toContainText('Feil passord', { timeout: 15_000 })
  await expect(pc.getByText('Se etter skrivefeil'), 'it has still not logged in').toBeVisible()
  await expectFewWords(pc)

  barn.send(await barn.draw(phone, '#345'))
  for (const page of [phone, pc]) {
    await expect(status(page)).toHaveText('Første bilde er kommet.', { timeout: 15_000 })
    await expect(page.locator('.lv-img')).toHaveJSProperty('naturalHeight', 960)
    await expectFewWords(page)
  }
  await expect(pc.getByText('Se etter skrivefeil')).toHaveCount(0)
  expect(await pc.locator('.lv-rows').boundingBox(), 'the list stands still').toEqual(list)
  expect(downloads, 'one picture is fetched once').toHaveLength(1)
  await pc.getByRole('link', { name: 'Forrige' }).click()
  await expect(pc.getByRole('button', { pressed: true }), 'the choice is kept').toHaveText('30 sek')
  await pc.context().close()
})

test('the phone can read the steps too, and no stranger gets the account', async ({ page, barn, playwright }) => {
  await page.goto(`${barn.url}kamera/pc`)
  await page.getByRole('link', { name: 'Vis stegene her' }).tap()
  await expect(page.getByText('Steg 1 av 5')).toBeVisible()
  const asked = asksFor(page, '/_serverFn/')
  await page.getByRole('link', { name: 'Neste' }).tap()
  await expect(values(page)).toHaveCount(5)
  for (const step of [3, 4]) {
    await page.getByRole('link', { name: 'Neste' }).tap()
    await expect(page.getByText(`Steg ${step} av 5`)).toBeVisible()
    await page.waitForTimeout(5_500)
  }
  expect(asked, 'one question for the account, and none on the steps after it').toHaveLength(1)
  const stranger = await playwright.request.newContext()
  const answer = await stranger.get(new URL(asked[0], barn.url).href)
  expect([answer.status(), await answer.text()]).toEqual([401, ''])
  await stranger.dispose()

  await page.goto(`${barn.url}kamera/pc?steg=4`)
  const tops = () => page.locator('.lv-intervals button').evaluateAll((all) => new Set(all.map((button) => button.getBoundingClientRect().top)).size)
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
  const text = page.getByText('Passordet kan bare brukes')
  const place = await text.boundingBox()
  barn.wake()
  const asked = asksFor(page, '/_serverFn/')
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(values(page)).toHaveCount(5)
  await expect(title(page)).toBeFocused()
  expect(asked, 'one question for each tap').toHaveLength(1)
  expect(await text.boundingBox(), 'the text stands still when the values come').toEqual(place)
})

for (const path of ['kamera', 'kamera/pc']) {
  test(`the link at the bottom of /${path} stands still when a message comes above it`, async ({ page, barn }) => {
    test.setTimeout(60_000)
    await page.goto(`${barn.url}${path}`)
    await expect(status(page)).toHaveText('Kameraet har ikke logget inn ennå.')
    const places = async () => {
      const found = []
      for (const width of [320, 390, 430]) {
        await page.setViewportSize({ width, height: 667 })
        found.push(await page.locator('.lv-foot .lv-btn').last().evaluate((link) => link.getBoundingClientRect().top))
      }
      return found
    }
    const before = await places()
    barn.sendToFullDisk(await barn.draw(page, '#345')) // the longest message
    await expect(page.locator('.lv-later')).toBeVisible({ timeout: 15_000 })
    expect(await places()).toEqual(before)
    barn.silence()
    await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible({ timeout: 20_000 })
    expect(await places()).toEqual(before)
  })
}
