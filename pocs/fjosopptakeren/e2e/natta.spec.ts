import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

/** The paths the page asks for from now on that start with this, in order. */
function asksFor(page: Page, start: string) {
  const paths: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith(start)) paths.push(pathname)
  })
  return paths
}

/** The phone sleeps and is taken up again. */
const takeUp = (page: Page) => page.evaluate(() => {
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }
})

test('«Se natta» opens the last day, newest first: the first picture of each ten minutes, whole, under its own time', async ({ page, barn }) => {
  await page.goto(barn.url)
  const [fourThree, sixteenNine] = [await barn.draw(page, '#345'), await barn.draw(page, '#543', 720)]
  barn.fill(fourThree, ['2027-04-06T04:41:19.999Z', '2027-04-06T04:45:00Z', '2027-04-06T21:59:59Z', '2027-04-06T22:18:07Z', '2027-04-06T22:19:59Z'].map(Date.parse))
  barn.fill(sixteenNine, ['2027-04-07T04:30:02Z', '2027-04-07T04:40:00Z', '2027-04-07T04:39:59.900Z', '2027-04-07T04:41:00Z'].map(Date.parse)) // two saved in the other order
  await page.getByRole('link', { name: 'Se natta' }).tap()

  await expect(page).toHaveURL(`${barn.url}natta`)
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeVisible()
  await expect(page.getByText('Siste døgn til 06:41', { exact: true })).toBeVisible()
  expect(await page.locator('.day h2, .day h3, .day li').allTextContents()).toEqual(['7.\u00a0april', '06', '06:40', '06:30', '00', '00:18', '6.\u00a0april', '23', '23:59', '06', '06:45'])
  await expect(page.getByText('Døgnet starter 6.\u00a0april 06:41', { exact: true })).toBeVisible()
  await expect(page).toHaveTitle('Natta, Fjøset')
  await expect(page.locator('h1')).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41')

  for (const [time, height] of [['06:40', 720], ['00:18', 960]] as const) {
    const picture = page.getByRole('img', { name: `Bilde fra fjøset, ${time}`, exact: true })
    await expect(picture).toHaveJSProperty('naturalHeight', height)
    await expect(picture).toHaveCSS('object-fit', 'contain')
    const box = (await picture.boundingBox())!
    expect(box.width / box.height, 'the same box for every shape').toBeCloseTo(3 / 2)
  }
  await expectGoodPage(page)

  const back = page.getByRole('link', { name: 'Fjøset' })
  expect((await back.boundingBox())!.height).toBe(48)
  await back.tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeVisible()
})

test('the page says that it fetches, that the camera has sent nothing, and when the first picture of a new camera came', async ({ page, barn }) => {
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status').getByRole('heading', { name: 'Henter natta' })).toBeVisible()
  await expectGoodPage(page)
  letThrough()
  await expect(page.getByRole('status').getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await expect(page.getByText('Kameraet har ikke sendt noe ennå.', { exact: true })).toBeVisible()
  await expectGoodPage(page)

  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T02:12:30Z', '2027-04-07T02:20:00Z'].map(Date.parse))
  await page.reload()
  await expect(page.getByText('Første bilde kom 04:12', { exact: true })).toBeVisible()
  await expect(page.getByText('Døgnet starter')).toHaveCount(0)
})

test('a day of 17,280 pictures is asked for once, in under 20 kB, only the small pictures near the screen are fetched, and nothing moves when they come', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 17_280 }, (_, i) => NOW - (17_280 - i) * 5_000))
  const sizes: Promise<number>[] = []
  page.on('response', (answer) => {
    if (new URL(answer.url()).pathname.startsWith('/_serverFn/')) sizes.push(answer.body().then((body) => body.length))
  })
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  const fetched = asksFor(page, '/bilde/')
  await page.goto(`${barn.url}natta`)
  const cells = page.getByRole('listitem')
  await expect(cells).toHaveCount(145) // the day starts inside a ten minutes
  const places = () => cells.evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().top))
  const before = await places()
  letThrough()
  await expect(page.getByRole('img').first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(await places()).toEqual(before)

  expect(sizes).toHaveLength(1)
  expect(await sizes[0]).toBeLessThan(20_000)

  expect(fetched.length, 'on opening').toBeLessThanOrEqual(30)
  for (let left = true; left; ) {
    const [wanted, onScreen] = await cells.evaluateAll((all) => [844 + 290, 844].map((edge) => all.filter((cell) => cell.getBoundingClientRect().top < edge).length))
    await expect.poll(() => fetched.length, 'what stands less than 300 px below the screen is on its way').toBeGreaterThanOrEqual(wanted)
    expect(wanted === 145 || wanted > onScreen).toBe(true)
    left = await page.evaluate(() => {
      const before = scrollY
      scrollBy(0, 250)
      return scrollY > before
    })
  }
  expect(new Set(fetched).size, 'each picture once').toBe(fetched.length)
  expect(fetched).toHaveLength(145)
})

test('a small picture that can’t be fetched becomes a dashed box with its time, and nothing around it moves', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T04:10:00Z', '2027-04-07T04:20:00Z', '2027-04-07T04:30:00Z', '2027-04-07T04:40:00Z'].map(Date.parse))
  let fail = () => {}
  const held = new Promise<void>((resolve) => (fail = resolve))
  let first = true
  await page.route('**/bilde/**', async (route) => {
    const broken = !first // the newest one comes, the others do not
    first = false
    await held
    await (broken ? route.fulfill({ status: 502 }) : route.continue())
  })
  await page.goto(`${barn.url}natta`)
  const boxes = () => page.locator('.lv-cell, .lv-thumb, .end').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  await expect(page.getByRole('img')).toHaveCount(4)
  const before = await boxes()
  fail()
  const dashed = page.getByRole('listitem').filter({ has: page.locator('.lv-missing') })
  await expect(dashed).toHaveText(['06:30', '06:20', '06:10'])
  await expect(page.getByRole('img')).toHaveJSProperty('naturalHeight', 960)
  await expect(page.locator('.lv-missing').first()).toHaveCSS('border', '1px dashed rgb(115, 125, 116)')
  expect(await boxes()).toEqual(before)
  await expectGoodPage(page)
})

test('without an answer in 5 seconds the page says so, never in amber, and «Prøv igjen» asks again and moves the focus to «Natta»', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), [NOW])
  const held: Route[] = [] // on a link where nothing comes through, so it is the page that gives up
  await page.route('**/_serverFn/**', (route) => void held.push(route))
  await page.goto(`${barn.url}natta`)
  const says = page.getByRole('status').getByRole('heading')
  await expect(says).toHaveText('Henter natta')
  await expect(says).toHaveText('Får ikke kontakt med Lammevakt', { timeout: 5_800 })
  const retry = page.getByRole('button')
  await expect(retry).toHaveText('Prøv igjen')
  expect(await retry.boundingBox()).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 56 })
  const colours = await page.locator('main *').evaluateAll((all) => all.map((part) => getComputedStyle(part).color))
  expect(colours).not.toContain('rgb(255, 180, 61)')
  await expectGoodPage(page)
  expect(held, 'it does not ask by itself').toHaveLength(1)

  await retry.evaluate((button) => button.addEventListener('mousedown', (press) => press.preventDefault())) // as in Safari, a tap does not focus it
  await retry.tap()
  await expect(retry).toHaveText('Prøver')
  await expectGoodPage(page)
  expect(held).toHaveLength(2)
  await held[1].continue()
  await expect(page.getByText('Siste døgn til 06:41', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeFocused()
  await expect(retry).toHaveCount(0)
})

test('taken up again while it asks, the page does not say that no answer came', async ({ page, barn }) => {
  const held: Route[] = []
  await page.route('**/_serverFn/**', (route) => void held.push(route))
  await page.goto(`${barn.url}natta`)
  await expect.poll(() => held.length).toBe(1)
  await takeUp(page)
  await expect.poll(() => held.length).toBe(2)
  await page.waitForTimeout(500) // the question it gave up has failed by now
  await expect(page.getByRole('status')).toHaveText('Henter natta')
})

test('a new day tries only the failed pictures near the screen again', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - i * 10 * 60_000))
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  await page.goto(`${barn.url}natta`)
  const missing = page.locator('.lv-missing')
  await expect(missing.first()).toBeVisible()
  await expect.poll(async () => {
    await page.evaluate(() => scrollBy(0, 250))
    return missing.count()
  }, { intervals: [50], timeout: 20_000 }).toBeGreaterThanOrEqual(144)
  await page.evaluate(() => scrollTo(0, 0))
  await page.unroute('**/bilde/**')

  const fetched = asksFor(page, '/bilde/')
  barn.setClock('2027-04-07T04:42:20+00:00')
  await takeUp(page)
  await expect(page.locator('.sub')).toHaveText('Siste døgn til 06:42')
  await expect(page.getByRole('img').first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(fetched.length).toBeLessThanOrEqual(30)
  expect(new Set(fetched).size, 'each picture once').toBe(fetched.length)

  const cells = page.getByRole('listitem')
  await cells.last().scrollIntoViewIfNeeded()
  await expect(cells.last().getByRole('img'), 'the rest when they come near').toHaveJSProperty('naturalHeight', 960)
})

test('taken up again, the phone asks once and shows the new day. Without an answer the old one stays', async ({ page, barn }) => {
  test.setTimeout(45_000)
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, [NOW])
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  const asked = asksFor(page, '/_serverFn/')
  await page.goto(`${barn.url}natta`)
  const [sub, times] = [page.locator('.sub'), page.getByRole('listitem')]
  await expect(sub).toHaveText('Siste døgn til 06:41')
  await expect(page.locator('.lv-missing')).toHaveCount(1)
  await page.unroute('**/bilde/**')
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [Date.parse('2027-04-07T05:11:00Z')])
  await page.waitForTimeout(6_000)
  expect(asked, 'never while he looks').toHaveLength(1)

  await takeUp(page)
  await expect(sub).toHaveText('Siste døgn til 07:12')
  await expect(times).toHaveText(['07:11', '06:41'])
  await expect(page.locator('.lv-missing'), 'the picture that failed is tried again').toHaveCount(0)
  await expect(page.getByRole('img')).toHaveCount(2)
  await expectGoodPage(page)
  expect(asked).toHaveLength(2)

  barn.setClock('2027-04-07T06:00:00+00:00')
  barn.silence()
  await takeUp(page)
  await page.waitForTimeout(6_000)
  await expect(sub).toHaveText('Siste døgn til 07:12')
  await expect(times).toHaveCount(2)
  await expect(page.getByRole('button')).toHaveCount(0)
  await expectGoodPage(page)
  expect(asked).toHaveLength(3)
})
