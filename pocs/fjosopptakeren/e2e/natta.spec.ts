import { expect, type Page } from '@playwright/test'
import { expectGoodPage, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ clock: '2027-04-07T04:41:20+00:00', timezoneId: 'Pacific/Auckland' })
const NOW = Date.parse('2027-04-07T04:41:20Z')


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
  await expect(page).toHaveTitle('Natta, Fjøsopptakeren')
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

test('a day of 17,280 pictures is asked for once, in under 20 kB, and nothing moves when the pictures come', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 17_280 }, (_, i) => NOW - (17_280 - i) * 5_000))
  const sizes = answerSizes(page)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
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
})

test('a small picture that fails keeps its box, also with everything at 200 %', async ({ page, barn }) => {
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  await page.setViewportSize({ width: 195, height: 844 })
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW])
  const failed = page.waitForResponse('**/bilde/**')
  await page.goto(`${barn.url}natta`)
  await failed
  const picture = page.getByRole('img', { name: 'Bilde' })
  await expect(picture).toHaveJSProperty('complete', true)
  const box = (await picture.boundingBox())!
  expect(box.width / box.height).toBeCloseTo(3 / 2)
})
