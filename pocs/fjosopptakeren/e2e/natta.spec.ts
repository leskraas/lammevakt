import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ clock: '2027-04-07T04:41:20+00:00', timezoneId: 'Pacific/Auckland' })
const NOW = Date.parse('2027-04-07T04:41:20Z')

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
  expect(await page.locator('.day h2, .day h3, .day .lv-cell').allTextContents()).toEqual(['7.\u00a0april', '06', '06:40', '06:30', '00', '00:18', '6.\u00a0april', '23', '23:59', '06', '06:45'])
  await expect(page.getByText('Døgnet starter 6.\u00a0april 06:41', { exact: true })).toBeVisible()
  await expect(page).toHaveTitle('Natta, Fjøset')
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 3 hull over 10 min')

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
  expect(await line(page), 'dashed until the first picture').toEqual([['lv-hole', 0, 89.7], ['lv-seen', 89.7, 90.2], ['lv-blind', 90.2, 100]])
})

/** Every `step` seconds from one Norwegian time to another, such as '6 23:41:06' in April. */
const at = (time: string) => Date.parse(`2027-04-0${time.replace(' ', 'T')}+02:00`)
const every = (step: number, from: string, to: string) => {
  const times = []
  for (let t = at(from); t < at(to); t += step * 1000) times.push(t)
  return [...times, at(to)]
}
/** Each piece of the 24-hour line, with where it begins and ends in per cent of the line. */
const line = (page: Page) => page.locator('.lv-dayline').evaluate((line) => {
  const whole = line.getBoundingClientRect()
  return [...line.children].map((piece) => {
    const { left, right } = piece.getBoundingClientRect()
    return [piece.className, ...[left, right].map((x) => Math.round(((x - whole.left) / whole.width) * 1000) / 10)]
  })
})
const rows = (page: Page) => page.locator('.day li')

test('a stretch of more than 10 minutes without pictures is a row between its pictures, counted, and at its place on the line', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [
    ...every(15, '6 06:40:00', '6 14:02:40'), ...every(15, '6 14:16:55', '6 20:00:00'),
    ...every(15, '6 20:10:00', '6 23:41:06'), ...every(15, '7 00:18:12', '7 06:41:10'), // 20:00–20:10 is 10 minutes, and no gap
  ])
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 2 hull over 10 min')
  const gaps = rows(page).filter({ hasText: 'uten bilder' })
  await expect(gaps).toHaveText(['37 min uten bilder 23:41–00:18', '14 min uten bilder 14:02–14:16'])
  await expect(page.locator('.hour').filter({ hasText: 'hull' }).locator('.lv-cap')).toHaveText(['00 1 hull', '14 1 hull'])
  const texts = await rows(page).allTextContents()
  const row = texts.findIndex((text) => text.startsWith('37'))
  expect([texts[row - 1], texts[row + 1]]).toEqual(['00:18', '23:40'])
  expect((await gaps.first().boundingBox())!.height).toBe(56)

  await expect(page.getByRole('img', { name: 'Siste døgn: 2 hull over 10 min', exact: true })).toBeVisible()
  expect(await line(page)).toEqual([['lv-seen', 0, 30.6], ['lv-hole', 30.6, 31.6], ['lv-seen', 31.6, 70.8], ['lv-hole', 70.8, 73.4], ['lv-seen', 73.4, 100]])
  const hours = page.locator('.lv-ends span')
  await expect(hours).toHaveText(['06', '00', '18', '12'])
  const [noon, whole] = [(await hours.last().boundingBox())!, (await page.locator('.lv-dayline').boundingBox())!]
  expect((noon.x + noon.width / 2 - whole.x) / whole.width).toBeCloseTo((5 * 3600 + 18 * 60 + 40) / 86400, 2)
})

test('a gap going on now stands on top in amber, and one from before the day keeps its length and has its date', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...every(15, '6 09:55:09', '7 06:03:10')])
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 2 hull over 10 min')
  await expect(rows(page).first()).toHaveText('38 min uten bilder 06:03–nå')
  await expect(rows(page).last()).toHaveText('11 t 45 min uten bilder 5. april 22:10–09:55')
  const amber = 'rgb(255, 180, 61)'
  for (const [row, colour] of [[rows(page).first(), amber], [rows(page).last(), 'rgb(115, 125, 116)']] as const) {
    await expect(row).toHaveCSS('border-color', colour)
  }
  await expect(rows(page).first().getByText('uten bilder')).toHaveCSS('color', amber)
  await expect(page.locator('.lv-blind')).toHaveCSS('border-color', amber)
  expect(await line(page)).toEqual([['lv-hole', 0, 13.5], ['lv-seen', 13.5, 97.3], ['lv-blind', 97.4, 100]]) // 97.349, and the frame is measured from the other end
  await expectGoodPage(page)
})

test('after 52 hours without a picture that one gap is the whole day', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 02:33:12')])
  await page.goto(`${barn.url}natta`)
  await expect(rows(page)).toHaveText(['52 t 8 min uten bilder 5. april 02:33–nå'])
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 1 hull over 10 min')
  await expect(page.locator('.hour .lv-cap')).toHaveText('06 1 hull')
  expect(await line(page)).toEqual([['lv-blind', 0, 100]])
  await expectGoodPage(page)
})

test('a gap that has just begun is an open frame that ends where the line does', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), every(15, '6 06:40:00', '7 06:30:10'))
  await page.goto(`${barn.url}natta`)
  await expect(rows(page).first()).toHaveText('11 min uten bilder 06:30–nå')
  for (const width of [195, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const [frame, whole] = [(await page.locator('.lv-blind').boundingBox())!, (await page.locator('.lv-dayline').boundingBox())!]
    expect(frame.width, `room between its two borders at ${width} px`).toBeGreaterThan(4)
    expect(frame.x + frame.width).toBeCloseTo(whole.x + whole.width, 1)
  }
})

test('28 gaps, the longest texts and pictures alone between two gaps fit on every width', async ({ page, barn }) => {
  await page.goto(barn.url)
  // One picture every 47 minutes: 26 gaps between them, one before and one going on.
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...Array.from({ length: 27 }, (_, i) => at('6 09:55:09') + i * 47 * 60_000)])
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('img', { name: 'Siste døgn: 28 hull over 10 min', exact: true })).toBeVisible()
  await expect(rows(page).filter({ hasText: 'uten bilder' })).toHaveCount(28)
  const alone = await page.locator('.lv-seen').evaluateAll((all) => all.map((piece) => piece.getBoundingClientRect().width))
  expect(alone, 'a picture alone keeps two gaps apart').toEqual(Array(27).fill(1))
  await expectGoodPage(page)
})

/** The size of each answer from the app's server from now on. */
function answerSizes(page: Page) {
  const sizes: Promise<number>[] = []
  page.on('response', (answer) => {
    if (new URL(answer.url()).pathname.startsWith('/_serverFn/')) sizes.push(answer.body().then((body) => body.length))
  })
  return sizes
}

test('the most gaps a day can have are asked for once, in under 35 kB', async ({ page, barn }) => {
  await page.goto(barn.url)
  // One picture every 10 minutes and a tenth of a second, and one before the day.
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - 24 * 3_600_000 + (i - 1) * 600_100))
  const sizes = answerSizes(page)
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 144 hull over 10 min')
  expect(sizes).toHaveLength(1)
  expect(await sizes[0]).toBeLessThan(35_000)
})

test('a day of 17,280 pictures is asked for once, in under 20 kB, only the small pictures near the screen are fetched, and nothing moves when they come', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 17_280 }, (_, i) => NOW - (17_280 - i) * 5_000))
  const sizes = answerSizes(page)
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
  await expect(page.getByRole('img', { name: 'Bilde' }).first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(await places()).toEqual(before)

  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 Ingen hull over 10 min')
  await expect(page.getByRole('img', { name: 'Siste døgn: ingen hull over 10 min' })).toBeVisible()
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
  await expect(page.getByRole('img', { name: 'Bilde' })).toHaveCount(4)
  const before = await boxes()
  fail()
  const dashed = page.getByRole('listitem').filter({ has: page.locator('.lv-missing') })
  await expect(dashed).toHaveText(['06:30', '06:20', '06:10'])
  await expect(page.getByRole('img', { name: 'Bilde' })).toHaveJSProperty('naturalHeight', 960)
  await expect(page.locator('.lv-missing').first()).toHaveCSS('border', '1px dashed rgb(115, 125, 116)')
  expect(await boxes()).toEqual(before)
  await expectGoodPage(page)
})

test('between gap rows, small pictures are fetched only near the screen, and one that can’t be fetched is a dashed box in its place', async ({ page, barn }) => {
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, Array.from({ length: 72 }, (_, i) => NOW - (71 - i) * 20 * 60_000))
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  const fetched = asksFor(page, '/bilde/')
  await page.route('**/bilde/**', async (route) => {
    const broken = new URL(route.request().url()).pathname === fetched[1]
    await held
    await (broken ? route.fulfill({ status: 502 }) : route.continue())
  })
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:41 71 hull over 10 min')
  const near = await page.locator('.lv-cell').evaluateAll((all) => all.filter((cell) => cell.getBoundingClientRect().top < 844 + 300).length)
  await expect.poll(() => fetched.length).toBe(near)
  const boxes = () => page.locator('.day li, .lv-thumb').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  const before = await boxes()
  letThrough()
  await expect(page.getByRole('listitem').filter({ has: page.locator('.lv-missing') })).toHaveText(['06:21'])
  await page.waitForLoadState('networkidle')
  expect(fetched).toHaveLength(near)
  expect(await boxes()).toEqual(before)
  expect((await rows(page).allTextContents()).slice(0, 5)).toEqual(['06:41', '20\u00a0min uten bilder 06:21–06:41', '06:21', '20\u00a0min uten bilder 06:01–06:21', '06:01'])

  await expect.poll(async () => {
    await page.evaluate(() => scrollBy(0, 250))
    return fetched.length
  }, { intervals: [50], timeout: 20_000 }).toBe(72)
  expect(new Set(fetched).size, 'each picture once').toBe(72)

  const newest = (await page.getByRole('img', { name: 'Bilde fra fjøset, 06:41' }).elementHandle())!
  barn.setClock('2027-04-07T04:52:20+00:00')
  barn.fill(picture, [at('7 06:51:20')])
  await takeUp(page)
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:52 71 hull over 10 min')
  await expect(rows(page).first()).toHaveText('06:51')
  expect(await newest.evaluate((img) => img.isConnected), 'a new picture in the same hour keeps the ones that are there').toBe(true)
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
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - (144 - i) * 10 * 60_000))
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
  await expect(page.getByRole('status')).toHaveText('Siste døgn til 06:42 Ingen hull over 10 min')
  await expect(page.getByRole('img', { name: 'Bilde' }).first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(fetched.length).toBeLessThanOrEqual(30)
  expect(new Set(fetched).size, 'each picture once').toBe(fetched.length)

  const cells = page.getByRole('listitem')
  await cells.last().scrollIntoViewIfNeeded()
  await expect(cells.last().getByRole('img'), 'the rest when they come near').toHaveJSProperty('naturalHeight', 960)
})

test('taken up again, the phone asks once and shows the new day, with its count, line and gaps. Without an answer the old one stays', async ({ page, barn }) => {
  test.setTimeout(45_000)
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, [at('7 06:20:20')])
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  const asked = asksFor(page, '/_serverFn/')
  await page.goto(`${barn.url}natta`)
  const says = page.getByRole('status')
  await expect(says).toHaveText('Siste døgn til 06:41 1 hull over 10 min')
  await expect(rows(page)).toHaveText(['21 min uten bilder 06:20–nå', '06:20'])
  expect(await line(page)).toEqual([['lv-hole', 0, 98.5], ['lv-seen', 98.5, 98.8], ['lv-blind', 98.3, 100]])
  await expect(page.locator('.lv-missing')).toHaveCount(1)
  await page.unroute('**/bilde/**')
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [at('7 06:50:20'), at('7 07:11:00')])
  await page.waitForTimeout(6_000)
  expect(asked, 'never while he looks').toHaveLength(1)

  await takeUp(page)
  const newDay = async () => {
    await expect(says).toHaveText('Siste døgn til 07:12 2 hull over 10 min')
    await expect(page.getByRole('img', { name: 'Siste døgn: 2 hull over 10 min', exact: true })).toBeVisible()
    expect(await line(page)).toEqual([['lv-hole', 0, 96.4], ['lv-seen', 96.4, 96.7], ['lv-hole', 96.4, 98.5], ['lv-seen', 98.5, 98.8], ['lv-hole', 98.5, 99.9], ['lv-seen', 99.9, 100.2]])
    await expect(rows(page)).toHaveText(['07:11', '20 min uten bilder 06:50–07:11', '06:50', '30 min uten bilder 06:20–06:50', '06:20'])
  }
  await newDay()
  await expect(page.locator('.lv-missing'), 'the picture that failed is tried again').toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Bilde' })).toHaveCount(3)
  await expectGoodPage(page)
  expect(asked).toHaveLength(2)

  barn.setClock('2027-04-07T06:00:00+00:00')
  barn.silence()
  await takeUp(page)
  await page.waitForTimeout(6_000)
  await newDay()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expectGoodPage(page)
  expect(asked).toHaveLength(3)
})
