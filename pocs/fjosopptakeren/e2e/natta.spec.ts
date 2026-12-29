import { expect, type Page, type Route } from '@playwright/test'
import { asksFor, expectGoodPage, takeUp, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

test('«Natta» opens the last day, newest first: the first picture of each ten minutes, whole, under its own time', async ({ page, barn }) => {
  await page.goto(barn.url)
  const [fourThree, sixteenNine] = [await barn.draw(page, '#345'), await barn.draw(page, '#543', 720)]
  barn.fill(fourThree, ['2027-04-06T04:41:19.999Z', '2027-04-06T04:45:00Z', '2027-04-06T21:59:59Z', '2027-04-06T22:18:07Z', '2027-04-06T22:19:59Z'].map(Date.parse))
  barn.fill(sixteenNine, ['2027-04-07T04:30:02Z', '2027-04-07T04:40:00Z', '2027-04-07T04:39:59.900Z', '2027-04-07T04:41:00Z'].map(Date.parse)) // two saved in the other order
  await page.getByRole('link', { name: 'Natta' }).tap()

  await expect(page).toHaveURL(`${barn.url}natta`)
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeVisible()
  await expect(page.getByText('7.\u00a0april', { exact: true }), 'the date in the header').toBeVisible()
  await expect(page.locator('h1')).toBeFocused()
  await expect(rows(page)).toHaveText(['06:40', '06:30', '6 t 10 min uten bilder, 00:19–06:30'])
  await showAll(page)
  expect(await page.locator('.lv-body .lv-h3, a.lv-cell').allTextContents()).toEqual(['06:40', '06:30', '00:18', '6.\u00a0april', '23:59', '06:45'])
  await expect(page.getByText('Døgnet starter 6.\u00a0april 06:41', { exact: true })).toBeVisible()
  await expect(page).toHaveTitle('Natta, Lammevakt')
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 06:41')

  for (const [time, height] of [['06:40', 720], ['00:18', 960]] as const) {
    const picture = page.getByRole('img', { name: `Bilde fra fjøset, ${time}`, exact: true })
    await expect(picture).toHaveJSProperty('naturalHeight', height)
    await expect(picture).toHaveCSS('object-fit', 'contain')
    const box = (await picture.boundingBox())!
    expect(box.width / box.height, 'the same box for every shape').toBeCloseTo(16 / 9, 1)
  }
  await expectGoodPage(page)

  const back = page.getByRole('link', { name: 'Fjøset' })
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(48)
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
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Henter natta')
  await expectGoodPage(page)
  letThrough()
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet. Ingen bilder ennå')
  await expect(page.locator('.lv-none')).toHaveText('Ingen bilder ennå')
  await expect(page.getByRole('main').getByRole('link'), 'marks can be made without a picture').toHaveText([/^Merkinger/, /^Tall for 7 dager/])
  await expectGoodPage(page)

  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T02:12:30Z', '2027-04-07T02:20:00Z'].map(Date.parse))
  await page.reload()
  await expect(page.getByText('Første bilde kom 04:12', { exact: true })).toBeVisible()
  await expect(page.getByText('Døgnet starter')).toHaveCount(0)
  expect(await strokes(page), 'dots until the first picture').toEqual([['gap', 32], ['seen', 1], ['now', 15]])
})

/** Every `step` seconds from one Norwegian time to another, such as '6 23:41:06' in April. */
const at = (time: string) => Date.parse(`2027-04-0${time.replace(' ', 'T')}+02:00`)
const every = (step: number, from: string, to: string) => {
  const times = []
  for (let t = at(from); t < at(to); t += step * 1000) times.push(t)
  return [...times, at(to)]
}
/** The 48 strokes of the last eight hours, ten minutes each, as runs of the same kind. */
const strokes = (page: Page) => page.locator('.lv-strokes rect').evaluateAll((all) => {
  const runs: [string, number][] = []
  for (const one of all) {
    const kind = { 'lv-dot': 'gap', 'lv-open': 'now', 'lv-tall': 'mark' }[one.getAttribute('class') ?? ''] ?? 'seen'
    if (runs.at(-1)?.[0] === kind) runs.at(-1)![1]++
    else runs.push([kind, 1])
  }
  return runs
})
/** The pictures and the gaps, and not the places that wait for them. */
const rows = (page: Page) => page.locator('.lv-grid:not([aria-hidden]) li')
const more = (page: Page) => page.getByRole('button', { name: 'Vis fire timer til', exact: true })
/** Every hour of the day, four at a time. */
async function showAll(page: Page) {
  await expect(rows(page).first()).toBeVisible()
  while (await more(page).count()) await more(page).tap()
}
/** Scrolls what is between the header and the tabs, and says whether it moved. */
const scroll = (page: Page, by: number) => page.locator('.lv-main-part').evaluate((main, by) => {
  const before = main.scrollTop
  main.scrollBy(0, by)
  return main.scrollTop > before
}, by)
const toTop = (page: Page) => page.locator('.lv-main-part').evaluate((main) => main.scrollTo(0, 0))
const bottom = (page: Page) => page.locator('.lv-main-part').evaluate((main) => main.getBoundingClientRect().bottom)

test('a stretch of more than 10 minutes without pictures is a row between its pictures, and at its place in the strip', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [
    ...every(15, '6 06:40:00', '6 14:02:40'), ...every(15, '6 14:16:55', '6 20:00:00'),
    ...every(15, '6 20:10:00', '6 23:41:06'), ...every(15, '7 00:18:12', '7 06:41:10'), // 20:00–20:10 is 10 minutes, and not over the limit
  ])
  await page.goto(`${barn.url}natta`)
  await showAll(page)
  const gaps = rows(page).filter({ hasText: 'uten bilder' })
  await expect(gaps).toHaveText(['37 min uten bilder, 23:41–00:18', '14 min uten bilder, 14:02–14:16'])
  const texts = await rows(page).allTextContents()
  const row = texts.findIndex((text) => text.startsWith('37'))
  expect([texts[row - 1], texts[row + 1]]).toEqual(['00:18', '23:40'])
  expect((await gaps.first().boundingBox())!).toMatchObject({ x: 16, width: 358, height: 58 })
  await expect(gaps.first()).toHaveCSS('border-style', 'dashed')

  await expect(page.getByText('Hull 23:41–00:18', { exact: true }), 'the one in the last eight hours').toBeVisible()
  expect(await strokes(page)).toEqual([['seen', 5], ['gap', 4], ['seen', 39]])
  await expect(page.locator('.lv-hours span')).toHaveText(['22', '00', '02', '04', 'nå'])
})

test('a gap going on now stands on top in amber, and one from before the day keeps its length and has its date', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...every(15, '6 09:55:09', '7 06:03:10')])
  await page.goto(`${barn.url}natta`)
  await expect(page.getByText('Hull fra 06:03', { exact: true })).toBeVisible()
  await showAll(page)
  await expect(rows(page).first()).toHaveText('38 min uten bilder, 06:03–nå')
  await expect(rows(page).last()).toHaveText('11 t 45 min uten bilder, 5. april 22:10–09:55')
  const amber = 'rgb(255, 180, 61)'
  for (const [row, colour] of [[rows(page).first(), amber], [rows(page).last(), 'rgb(141, 151, 149)']] as const) {
    await expect(row).toHaveCSS('border-color', colour)
  }
  await expect(rows(page).first()).toHaveCSS('color', amber)
  await expect(page.locator('.lv-open').first()).toHaveCSS('stroke', amber)
  expect(await strokes(page)).toEqual([['seen', 43], ['now', 5]])
  await expectGoodPage(page)
})

test('after 52 hours without a picture that one gap is the whole day', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 02:33:12')])
  await page.goto(`${barn.url}natta`)
  await expect(rows(page)).toHaveText(['52 t 8 min uten bilder, 5. april 02:33–nå'])
  await expect(page.getByText('Hull fra 5. april 02:33', { exact: true })).toBeVisible()
  expect(await strokes(page)).toEqual([['now', 48]])
  await expectGoodPage(page)
})

test('a gap that has just begun is open in the strip up to now', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), every(15, '6 06:40:00', '7 06:30:10'))
  await page.goto(`${barn.url}natta`)
  await expect(rows(page).first()).toHaveText('11 min uten bilder, 06:30–nå')
  expect(await strokes(page)).toEqual([['seen', 46], ['now', 2]])
})

test('four hours are shown, each tap shows four more, and the last one what is left', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 10 }, (_, i) => NOW - (9 - i) * 3_600_000)) // in ten hours, with gaps between
  await page.goto(`${barn.url}natta`)
  await expect(page.locator('ol.lv-grid')).toHaveCount(5) // 06:41 back to 02:41
  await expect(page.getByText(/^(Første bilde|Døgnet)/)).toHaveCount(0)
  await more(page).tap()
  await expect(page.locator('ol.lv-grid')).toHaveCount(9)
  await more(page).tap()
  await expect(page.locator('ol.lv-grid')).toHaveCount(10)
  await expect(more(page)).toHaveCount(0)
  await expect(page.getByText('Første bilde kom 21:41', { exact: true })).toBeVisible()
})

test('in a long gap a tap goes on to the next picture, and never shows nothing', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('6 07:00:00'), at('6 16:00:00')])
  await page.goto(`${barn.url}natta`)
  await expect(rows(page)).toHaveText(['14 t 41 min uten bilder, 16:00–nå'])
  await more(page).tap()
  await expect(rows(page)).toHaveText(['14 t 41 min uten bilder, 16:00–nå', '16:00', '9 t uten bilder, 07:00–16:00'])
  await more(page).tap()
  await expect(rows(page).last()).toHaveText('07:00')
  await expect(more(page)).toHaveCount(0)
})

test('28 gaps, the longest texts and pictures alone between two gaps fit on every width', async ({ page, barn }) => {
  await page.goto(barn.url)
  // One picture every 47 minutes: 26 gaps between them, one before and one going on.
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...Array.from({ length: 27 }, (_, i) => at('6 09:55:09') + i * 47 * 60_000)])
  await page.goto(`${barn.url}natta`)
  await showAll(page)
  await expect(rows(page).filter({ hasText: 'uten bilder' })).toHaveCount(28)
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
  // One picture every 10 minutes and a tenth of a second, and one before the day.
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - 24 * 3_600_000 + (i - 1) * 600_100))
  const sizes = answerSizes(page)
  await page.goto(`${barn.url}natta`)
  await showAll(page)
  await expect(rows(page).filter({ hasText: 'uten bilder' })).toHaveCount(144)
  await page.waitForLoadState('networkidle')
  expect(sizes, 'the day, then the marks').toHaveLength(2)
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
  const cells = rows(page)
  await expect(cells).toHaveCount(24) // 06:40 back to 02:50
  const places = () => cells.evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().top))
  const before = await places()
  letThrough()
  await expect(page.getByRole('img', { name: /^Bilde fra/ }).first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(await places()).toEqual(before)

  await expect(page.getByText('Ingen hull over 10 min', { exact: true })).toBeVisible()
  expect(await strokes(page)).toEqual([['seen', 48]])
  expect(sizes, 'the day, then the marks').toHaveLength(2)
  expect(await sizes[0]).toBeLessThan(20_000)

  expect(fetched.length, 'on opening').toBeLessThanOrEqual(24)
  await showAll(page)
  await expect(cells).toHaveCount(145) // the day starts inside a ten minutes
  await toTop(page)
  const edge = await bottom(page)
  for (let left = true; left; ) {
    const [wanted, onScreen] = await cells.evaluateAll((all, edge) => [edge + 290, edge].map((edge) => all.filter((cell) => cell.getBoundingClientRect().top < edge).length), edge)
    await expect.poll(() => fetched.length, 'what stands less than 300 px below the screen is on its way').toBeGreaterThanOrEqual(wanted)
    expect(wanted === 145 || wanted > onScreen).toBe(true)
    left = await scroll(page, 250)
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
  const boxes = () => page.locator('a.lv-cell, .lv-thumb, .lv-rows').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  await expect(page.getByRole('img', { name: /^Bilde fra/ })).toHaveCount(4)
  const before = await boxes()
  fail()
  const dashed = rows(page).filter({ has: page.locator('.lv-missing') })
  await expect(dashed).toHaveText(['06:30', '06:20', '06:10'])
  await expect(page.getByRole('img', { name: /^Bilde fra/ })).toHaveJSProperty('naturalHeight', 960)
  await expect(page.locator('.lv-missing').first()).toHaveCSS('border', '2px dashed rgb(141, 151, 149)')
  expect(await boxes()).toEqual(before)
  await expectGoodPage(page)

  await page.getByRole('link', { name: 'Bilder fra 06:10', exact: true }).locator('.lv-missing').tap()
  await expect(page, 'a dashed box still opens its ten minutes').toHaveURL(`${barn.url}natta/2027-04-07T04:10Z`)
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
  await expect(page.locator('a.lv-cell')).toHaveCount(13)
  const near = await page.locator('a.lv-cell').evaluateAll((all, edge) => all.filter((cell) => cell.getBoundingClientRect().top < edge).length, await bottom(page) + 300)
  await expect.poll(() => fetched.length).toBe(near)
  const boxes = () => page.locator('.lv-grid li, .lv-thumb').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  const before = await boxes()
  letThrough()
  await expect(rows(page).filter({ has: page.locator('.lv-missing') })).toHaveText(['06:21'])
  await page.waitForLoadState('networkidle')
  expect(fetched).toHaveLength(near)
  expect(await boxes()).toEqual(before)
  expect((await rows(page).allTextContents()).slice(0, 5)).toEqual(['06:41', '20\u00a0min uten bilder, 06:21–06:41', '06:21', '20\u00a0min uten bilder, 06:01–06:21', '06:01'])

  await showAll(page)
  await toTop(page)
  await expect.poll(async () => {
    await scroll(page, 250)
    return fetched.length
  }, { intervals: [50], timeout: 20_000 }).toBe(72)
  expect(new Set(fetched).size, 'each picture once').toBe(72)

  const newest = (await page.getByRole('img', { name: 'Bilde fra fjøset, 06:41' }).elementHandle())!
  barn.setClock('2027-04-07T04:52:20+00:00')
  barn.fill(picture, [at('7 06:51:20')])
  await takeUp(page)
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 06:52')
  await expect(rows(page).first()).toHaveText('06:51')
  expect(await newest.evaluate((img) => img.isConnected), 'a new picture in the same hour keeps the ones that are there').toBe(true)
  await expectGoodPage(page)
})

test('without an answer in 5 seconds the page says so, never in amber, and «Prøv igjen» asks again and moves the focus to «Natta»', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), [NOW])
  const held: Route[] = [] // on a link where nothing comes through, so it is the page that gives up
  await page.route('**/_serverFn/**', (route) => void held.push(route))
  await page.goto(`${barn.url}natta`)
  const says = page.getByRole('main').getByRole('status')
  await expect(says).toHaveText('Henter natta')
  await expect(says).toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 5_800 })
  const retry = page.getByRole('button')
  await expect(retry).toHaveText('Prøv igjen')
  expect(await retry.boundingBox()).toMatchObject({ x: 16, width: 390 - 2 * 16, height: 58 })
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
  await expect(says).toHaveText('Natta er hentet, til 06:41')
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
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Henter natta')
})

test('a new day tries only the failed pictures near the screen again', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - (144 - i) * 10 * 60_000))
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  await page.goto(`${barn.url}natta`)
  await showAll(page)
  const missing = page.locator('.lv-missing')
  await expect(missing.first()).toBeVisible()
  await expect.poll(async () => {
    await scroll(page, 250)
    return missing.count()
  }, { intervals: [50], timeout: 20_000 }).toBeGreaterThanOrEqual(144)
  await toTop(page)
  await page.unroute('**/bilde/**')

  const fetched = asksFor(page, '/bilde/')
  barn.setClock('2027-04-07T04:42:20+00:00')
  await takeUp(page)
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 06:42')
  await expect(page.getByRole('img', { name: /^Bilde fra/ }).first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(fetched.length).toBeLessThanOrEqual(30)
  expect(new Set(fetched).size, 'each picture once').toBe(fetched.length)

  const cells = rows(page)
  await cells.last().scrollIntoViewIfNeeded()
  await expect(cells.last().getByRole('img'), 'the rest when they come near').toHaveJSProperty('naturalHeight', 960)
})

test('taken up again, the phone asks once and shows the new day, with its strip and gaps. Without an answer the old one stays', async ({ page, barn }) => {
  test.setTimeout(45_000)
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, [at('7 06:20:20')])
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  const asked = asksFor(page, '/_serverFn/')
  await page.goto(`${barn.url}natta`)
  const says = page.getByRole('main').getByRole('status')
  await expect(says).toHaveText('Natta er hentet, til 06:41')
  await expect(page.getByText('Hull fra 06:20', { exact: true })).toBeVisible()
  await expect(rows(page)).toHaveText(['21 min uten bilder, 06:20–nå', '06:20'])
  expect(await strokes(page)).toEqual([['gap', 45], ['now', 3]]) // the ten minutes it came in are never rounded in our favour
  await expect(page.locator('.lv-missing')).toHaveCount(1)
  await page.unroute('**/bilde/**')
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [at('7 06:50:20'), at('7 07:11:00')])
  await page.waitForTimeout(6_000)
  expect(asked, 'the day, then the marks, and never while he looks').toHaveLength(2)

  await takeUp(page)
  const newDay = async () => {
    await expect(says).toHaveText('Natta er hentet, til 07:12')
    await expect(page.getByText('2 hull over 10 min', { exact: true })).toBeVisible()
    expect(await strokes(page)).toEqual([['gap', 47], ['seen', 1]])
    await expect(rows(page)).toHaveText(['07:11', '20 min uten bilder, 06:50–07:11', '06:50', '30 min uten bilder, 06:20–06:50', '06:20'])
  }
  await newDay()
  await expect(page.locator('.lv-missing'), 'the picture that failed is tried again').toHaveCount(0)
  await expect(page.getByRole('img', { name: /^Bilde fra/ })).toHaveCount(3)
  await expectGoodPage(page)
  expect(asked).toHaveLength(4)

  barn.setClock('2027-04-07T06:00:00+00:00')
  barn.silence()
  await takeUp(page)
  await page.waitForTimeout(6_000)
  await newDay()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expectGoodPage(page)
  expect(asked, 'no day, so no marks').toHaveLength(5)
})
