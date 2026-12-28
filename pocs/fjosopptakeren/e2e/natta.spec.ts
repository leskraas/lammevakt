import { expect, type Page, type Route } from '@playwright/test'
import { asksFor, expectGoodPage, takeUp, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

const rows = (page: Page) => page.locator('.lv-grid li')
const gaps = (page: Page) => page.locator('.lv-gap')
const strip = (page: Page) => page.locator('.lv-strip .lv-pair')
const more = (page: Page) => page.getByRole('button', { name: 'Vis fire timer til' })
/** Brings the rest of the day, four hours at a time. */
async function showAll(page: Page) {
  for (let taps = 0; taps < 5; taps++) await more(page).tap()
  await expect(more(page)).toHaveCount(0)
}
const plain = (texts: string[]) => texts.map((text) => text.replace(/\s/g, ' '))
/** The 48 strokes, one for each ten minutes from 22:50 to now: `|` with pictures, `.` a gap, `o` one going on, `T` a mark. */
const strokes = (page: Page) => page.locator('.lv-strokes g > *').evaluateAll((all) => all.map((one) => ({ '': '|', 'lv-dot': '.', 'lv-open': 'o', 'lv-tall': 'T' })[one.getAttribute('class') ?? '']).join(''))
const amber = 'rgb(255, 180, 61)'
const edge = 'rgb(141, 151, 149)'

test('«Natta» opens the last day, newest first: the first picture of each ten minutes, whole, under its own time', async ({ page, barn }) => {
  await page.goto(barn.url)
  const [fourThree, sixteenNine] = [await barn.draw(page, '#345'), await barn.draw(page, '#543', 720)]
  barn.fill(fourThree, ['2027-04-06T04:41:19.999Z', '2027-04-06T04:45:00Z', '2027-04-06T21:59:59Z', '2027-04-06T22:18:07Z', '2027-04-06T22:19:59Z'].map(Date.parse))
  barn.fill(sixteenNine, ['2027-04-07T04:30:02Z', '2027-04-07T04:40:00Z', '2027-04-07T04:39:59.900Z', '2027-04-07T04:41:00Z'].map(Date.parse)) // two saved in the other order
  await page.getByRole('link', { name: 'Natta' }).tap()

  await expect(page).toHaveURL(`${barn.url}natta`)
  await expect(page).toHaveTitle('Natta, Lammevakt')
  await expect(page.getByRole('heading', { name: 'Natta', level: 1 })).toBeFocused()
  await expect(page.locator('.lv-head')).toHaveText('Natta7.\u00a0april')
  await expect(strip(page)).toHaveText('3 hull over 10 minsiste 8 timer')
  await expect(rows(page), 'four hours at first').toHaveText(['06:40', '06:30', /^6\st\s10\smin uten bilder, 00:19–06:30$/])
  await showAll(page)
  expect(plain(await page.locator('.lv-h3, .lv-grid li').allTextContents())).toEqual([
    '06:40', '06:30', '6 t 10 min uten bilder, 00:19–06:30', '00:18', '18 min uten bilder, 23:59–00:18',
    '6. april', '23:59', '17 t 14 min uten bilder, 06:45–23:59', '06:45',
  ])
  await expect(page.getByText('Døgnet starter 6.\u00a0april 06:41', { exact: true })).toBeVisible()

  for (const [time, height] of [['06:40', 720], ['00:18', 960]] as const) {
    const picture = page.getByRole('img', { name: `Bilde fra fjøset, ${time}`, exact: true })
    await expect(picture).toHaveJSProperty('naturalHeight', height)
    await expect(picture).toHaveCSS('object-fit', 'contain')
    const box = (await picture.boundingBox())!
    expect(box.width / box.height, 'the same box for every shape').toBeCloseTo(16 / 9, 1)
  }
  await expectGoodPage(page)
  await expect(page.getByRole('link', { name: 'Merkinger' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tall for 7 dager' })).toBeVisible()
  await page.getByRole('link', { name: 'Fjøset' }).tap()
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
  await expect(page.getByText('Henter natta')).toBeVisible()
  await expectGoodPage(page)
  letThrough()
  await expect(page.getByText('Ingen bilder ennå', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Merkinger' }), 'a mark can be made before the first picture').toBeVisible()
  await expect(more(page)).toHaveCount(0)
  await expectGoodPage(page)

  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T02:12:30Z', '2027-04-07T02:20:00Z'].map(Date.parse))
  await page.reload()
  await expect(page.getByText('Første bilde kom 04:12', { exact: true })).toBeVisible()
  await expect(page.getByText('Døgnet starter')).toHaveCount(0)
  expect(await strokes(page), 'nobody knows before the first picture').toBe('.'.repeat(32) + '|' + 'o'.repeat(15))
})

test('while it fetches, the frame, the times and the places stand as they will, and nothing moves when the pictures come', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 1_441 }, (_, i) => NOW - i * 60_000).reverse())
  await page.clock.setFixedTime(NOW)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`${barn.url}natta`)
  await expect(page.getByText('Henter natta')).toBeVisible()
  const cells = page.locator('.lv-grid .lv-cell')
  const seen = () => cells.evaluateAll((all) => all.map((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return [one.textContent, ...[x, y, width, height].map(Math.round)] }))
  await expect(cells.first()).toHaveText('06:40')
  const before = await seen()
  letThrough()
  await expect(strip(page)).toHaveText('Ingen hull over 10 minsiste 8 timer')
  expect(before).toHaveLength(24)
  for (const [i, [said, ...place]] of (await seen()).entries()) {
    expect(said).toBe(before[i][0])
    for (const [k, at] of place.entries()) expect(Math.abs(Number(at) - Number(before[i][k + 1])), `${said}, to the pixel`).toBeLessThanOrEqual(1)
  }
})

/** Every `step` seconds from one Norwegian time to another, such as '6 23:41:06' in April. */
const at = (time: string) => Date.parse(`2027-04-0${time.replace(' ', 'T')}+02:00`)
const every = (step: number, from: string, to: string) => {
  const times = []
  for (let t = at(from); t < at(to); t += step * 1000) times.push(t)
  return [...times, at(to)]
}

test('a stretch of more than 10 minutes without pictures is a row between its pictures, and dots at its place in the strip', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [
    ...every(15, '6 06:40:00', '6 14:02:40'), ...every(15, '6 14:16:55', '6 20:00:00'),
    ...every(15, '6 20:10:00', '6 23:41:06'), ...every(15, '7 00:18:12', '7 06:41:10'), // 20:00–20:10 is 10 minutes, and not over the limit
  ])
  await page.goto(`${barn.url}natta`)
  await expect(strip(page)).toHaveText('Hull 23:41–00:18siste 8 timer')
  await expect(page.getByRole('img', { name: 'Bilder de siste åtte timene. Hull 23:41–00:18', exact: true })).toBeVisible()
  expect(await strokes(page)).toBe('|||||....' + '|'.repeat(39)) // the fifth is 23:40
  await expect(page.locator('.lv-hours span')).toHaveText(['22', '00', '02', '04', 'nå'])
  await showAll(page)
  await expect(gaps(page)).toHaveText([/^37\smin uten bilder, 23:41–00:18$/, /^14\smin uten bilder, 14:02–14:16$/])
  const texts = await rows(page).allTextContents()
  const row = texts.findIndex((text) => text.startsWith('37'))
  expect([texts[row - 1], texts[row + 1]]).toEqual(['00:18', '23:40'])
  expect((await gaps(page).first().boundingBox())!.height).toBe(58)
})

test('a gap going on now stands on top in amber, and one from before the day keeps its length and has its date', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...every(15, '6 09:55:09', '7 06:03:10')])
  await page.goto(`${barn.url}natta`)
  await expect(strip(page)).toHaveText('Hull fra 06:03siste 8 timer')
  expect(await strokes(page)).toBe('|'.repeat(43) + 'ooooo')
  await expect(page.locator('.lv-open').first()).toHaveCSS('stroke', amber)
  await showAll(page)
  await expect(rows(page).first()).toHaveText(/^38\smin uten bilder, 06:03–nå$/)
  await expect(rows(page).last()).toHaveText(/^11\st\s45\smin uten bilder, 5\.\sapril 22:10–09:55$/)
  await expect(rows(page).first()).toHaveCSS('border', `2px dashed ${amber}`)
  await expect(rows(page).first()).toHaveCSS('color', amber)
  await expect(rows(page).last()).toHaveCSS('border', `2px dashed ${edge}`)
  await expectGoodPage(page)
})

test('after 52 hours without a picture that one gap is the whole day, and the strip says which day it began', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [at('5 02:33:12')])
  await page.goto(`${barn.url}natta`)
  await expect(rows(page)).toHaveText([/^52\st\s8\smin uten bilder, 5\.\sapril 02:33–nå$/])
  await expect(strip(page)).toHaveText('Hull fra 5.\u00a0april 02:33siste 8 timer')
  expect(await strokes(page)).toBe('o'.repeat(48))
  await expectGoodPage(page)
})

test('28 gaps, the longest texts and pictures alone between two gaps fit on every width', async ({ page, barn }) => {
  await page.goto(barn.url)
  // One picture every 47 minutes: 26 gaps between them, one before and one going on.
  barn.fill(await barn.draw(page, '#345'), [at('5 22:10:03'), ...Array.from({ length: 27 }, (_, i) => at('6 09:55:09') + i * 47 * 60_000)])
  await page.goto(`${barn.url}natta`)
  await expect(strip(page)).toHaveText('11 hull over 10 minsiste 8 timer')
  await showAll(page)
  await expect(gaps(page)).toHaveCount(28)
  await expectGoodPage(page)
})

/** Scrolls what scrolls on a phone, and says whether it could. */
const scroll = (page: Page, far: number) => page.locator('.lv-main-part').evaluate((middle, far) => {
  const before = middle.scrollTop
  middle.scrollBy(0, far)
  return middle.scrollTop !== before
}, far)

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
  await expect(gaps(page).first()).toBeVisible()
  await showAll(page)
  await expect(gaps(page)).toHaveCount(144)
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
  const cells = page.locator('.lv-grid li')
  await expect(page.getByText('Henter natta')).toHaveCount(0)
  await expect(cells, 'four hours').toHaveCount(24)
  const places = () => cells.evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().top))
  const before = await places()
  letThrough()
  await expect(page.getByRole('img', { name: 'Bilde fra' }).first()).toHaveJSProperty('naturalHeight', 960)
  await page.waitForLoadState('networkidle')
  expect(await places()).toEqual(before)

  await expect(strip(page)).toHaveText('Ingen hull over 10 minsiste 8 timer')
  expect(sizes).toHaveLength(1)
  expect(await sizes[0]).toBeLessThan(20_000)

  expect(fetched.length, 'on opening').toBeLessThanOrEqual(24)
  await showAll(page)
  await expect(cells).toHaveCount(145) // the day starts inside a ten minutes
  for (let left = true; left; ) {
    const [wanted, onScreen] = await cells.evaluateAll((all) => [844 + 200, 844].map((edge) => all.filter((cell) => cell.getBoundingClientRect().top < edge).length)) // the tabs take some of the 300 px
    await expect.poll(() => fetched.length, 'what stands less than 300 px below what is seen is on its way').toBeGreaterThanOrEqual(wanted)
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
  const boxes = () => page.locator('.lv-cell, .lv-thumb, .lv-small').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  await expect(page.getByRole('img', { name: 'Bilde fra' })).toHaveCount(4)
  const before = await boxes()
  fail()
  const dashed = page.getByRole('listitem').filter({ has: page.locator('.lv-missing') })
  await expect(dashed).toHaveText(['06:30', '06:20', '06:10'])
  await expect(page.getByRole('img', { name: 'Bilde fra' })).toHaveJSProperty('naturalHeight', 960)
  await expect(page.locator('.lv-missing').first()).toHaveCSS('border', `2px dashed ${edge}`)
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
  await expect(gaps(page).first()).toBeVisible()
  const near = await page.locator('.lv-cell').evaluateAll((all) => {
    const { bottom } = document.querySelector('.lv-main-part')!.getBoundingClientRect()
    return all.filter((cell) => cell.getBoundingClientRect().top < bottom + 300).length
  })
  await expect.poll(() => fetched.length).toBe(near)
  const boxes = () => page.locator('.lv-grid li, .lv-thumb').evaluateAll((all) => all.map((part) => JSON.stringify(part.getBoundingClientRect())))
  const before = await boxes()
  letThrough()
  await expect(page.getByRole('listitem').filter({ has: page.locator('.lv-missing') })).toHaveText(['06:21'])
  await page.waitForLoadState('networkidle')
  expect(fetched).toHaveLength(near)
  expect(await boxes()).toEqual(before)
  expect(plain(await rows(page).allTextContents()).slice(0, 5)).toEqual(['06:41', '20 min uten bilder, 06:21–06:41', '06:21', '20 min uten bilder, 06:01–06:21', '06:01'])

  await showAll(page)
  await scroll(page, -1e6) // each tap jumped past some
  await expect.poll(async () => {
    await scroll(page, 250)
    return fetched.length
  }, { intervals: [50], timeout: 20_000 }).toBe(72)
  expect(new Set(fetched).size, 'each picture once').toBe(72)

  const newest = (await page.getByRole('img', { name: 'Bilde fra fjøset, 06:41' }).elementHandle())!
  barn.setClock('2027-04-07T04:52:20+00:00')
  barn.fill(picture, [at('7 06:51:20')])
  await takeUp(page)
  await expect(rows(page).first()).toHaveText('06:51')
  expect(await newest.evaluate((img) => img.isConnected), 'a new picture in the same hour keeps the ones that are there').toBe(true)
  await expectGoodPage(page)
})

test('without an answer in 5 seconds the page says so, never in amber, and «Prøv igjen» asks again and moves the focus to «Natta»', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), [NOW])
  const held: Route[] = [] // on a link where nothing comes through, so it is the page that gives up
  await page.route('**/_serverFn/**', (route) => void held.push(route))
  await page.goto(`${barn.url}natta`)
  await expect(page.getByText('Henter natta')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible({ timeout: 5_800 })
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
  await expect(rows(page)).toHaveText(['06:41'])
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
  await expect(page.getByText('Henter natta')).toBeVisible()
  await expect(page.getByText('Får ikke kontakt')).toHaveCount(0)
})

test('a new day tries only the failed pictures near the screen again', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 145 }, (_, i) => NOW - (144 - i) * 10 * 60_000))
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  await page.goto(`${barn.url}natta`)
  const missing = page.locator('.lv-missing')
  await expect(missing.first()).toBeVisible()
  await showAll(page)
  await expect.poll(async () => {
    await scroll(page, 250)
    return missing.count()
  }, { intervals: [50], timeout: 20_000 }).toBeGreaterThanOrEqual(144)
  await scroll(page, -1e6)
  await page.unroute('**/bilde/**')

  const fetched = asksFor(page, '/bilde/')
  barn.setClock('2027-04-07T04:42:20+00:00')
  await takeUp(page)
  await expect(page.getByRole('img', { name: 'Bilde fra' }).first()).toHaveJSProperty('naturalHeight', 960)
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
  await expect(strip(page)).toHaveText('Hull fra 06:20siste 8 timer')
  await expect(rows(page)).toHaveText([/^21\smin uten bilder, 06:20–nå$/, '06:20'])
  expect(await strokes(page)).toBe('.'.repeat(45) + 'ooo')
  await expect(page.locator('.lv-missing')).toHaveCount(1)
  await page.unroute('**/bilde/**')
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [at('7 06:50:20'), at('7 07:11:00')])
  await page.waitForTimeout(6_000)
  expect(asked, 'never while he looks').toHaveLength(1)

  await takeUp(page)
  const newDay = async () => {
    await expect(strip(page)).toHaveText('2 hull over 10 minsiste 8 timer')
    expect(await strokes(page), 'from 23:20 now').toBe('.'.repeat(47) + '|')
    await expect(rows(page)).toHaveText(['07:11', /^20\smin uten bilder, 06:50–07:11$/, '06:50', /^30\smin uten bilder, 06:20–06:50$/, '06:20'])
  }
  await newDay()
  await expect(page.locator('.lv-missing'), 'the picture that failed is tried again').toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Bilde fra' })).toHaveCount(3)
  await expectGoodPage(page)
  expect(asked).toHaveLength(2)

  barn.setClock('2027-04-07T06:00:00+00:00')
  barn.silence()
  await takeUp(page)
  await page.waitForTimeout(6_000)
  await newDay()
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toHaveCount(0)
  await expectGoodPage(page)
  expect(asked).toHaveLength(3)
})
