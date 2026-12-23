import { expect } from '@playwright/test'
import { expectGoodPage, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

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
  await expect(page).toHaveTitle('Natta, Fjøsopptakeren')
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

test('a day of 17,280 pictures is asked for once, in under 20 kB, and nothing moves when the pictures come', async ({ page, barn }) => {
  await page.goto(barn.url)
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
})

test('a small picture that fails keeps its box, also with everything at 200 %', async ({ page, barn }) => {
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  await page.setViewportSize({ width: 195, height: 844 })
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW])
  const failed = page.waitForResponse('**/bilde/**')
  await page.goto(`${barn.url}natta`)
  await failed
  const picture = page.getByRole('img')
  await expect(picture).toHaveJSProperty('complete', true)
  const box = (await picture.boundingBox())!
  expect(box.width / box.height).toBeCloseTo(3 / 2)
})
