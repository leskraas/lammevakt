import { expect, type Page, type Response, type Route } from '@playwright/test'
import { asksFor, downloadsOf, expectAccessible, expectGoodPage, forget, inMemory, picturesInMemory, takeUp, test, type Barn } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

const cell = (page: Page, time: string) => page.getByRole('link', { name: `Bilder fra ${time}`, exact: true })
/** Natta shows four hours at a time. */
async function show(page: Page, time?: string) {
  await expect(page.locator('.lv-grid:not([aria-hidden])').first()).toBeVisible() // also when there are only gaps in them
  const more = page.getByRole('button', { name: 'Vis fire timer til', exact: true })
  while (await more.count() && !(time && await cell(page, time).count())) await more.tap()
}
/** How far down Natta is scrolled. */
const scrolled = (page: Page) => page.locator('.lv-main-part').evaluate((main) => main.scrollTop)
const steps = (page: Page) => page.locator('.lv-equal').getByRole('button')
const previous = (page: Page) => steps(page).first() // «Forrige», or «Til 02:19»
const next = (page: Page) => steps(page).last()
const slider = (page: Page) => page.getByRole('slider', { name: 'Bilde' })
const count = (page: Page) => page.locator('#list')
/** «7. april, 02:20–02:29» */
const range = (page: Page) => page.locator('.lv-body .lv-pair .lv-muted')
const time = (page: Page) => page.getByRole('heading', { level: 1 })

/** The way back in the header. The tab leads to the same page. */
const toNatta = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Natta', exact: true })

/** The phone is taken up on ten minutes, and the new day is there before the farmer goes back. */
async function dayComes(page: Page) {
  const answer = page.waitForResponse('**/_serverFn/**')
  await takeUp(page)
  await (await answer).finished()
  await page.waitForTimeout(300) // nothing on the page shows that it came
}

test('a tap on a picture in Natta opens its ten minutes on that picture, and «Forrige» and «Neste» step through every one', async ({ page, barn }) => {
  await page.goto(barn.url)
  const start = Date.parse('2027-04-07T00:20:00Z')
  const times = Array.from({ length: 40 }, (_, i) => start + i * 15_000 + 1_000)
  times[20] = times[19] // two with the same time
  barn.fill(await barn.draw(page, '#345'), ['2027-04-06T04:40:30Z', '2027-04-06T04:45:00Z'].map(Date.parse)) // the day starts between them
  barn.fill(await barn.draw(page, '#345'), [...times, NOW - 20_000])
  await page.goto(`${barn.url}natta`)
  await show(page, '02:20')

  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await cell(page, '02:20').tap()
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(page).toHaveTitle('Bilder fra 02:20, Lammevakt')
  await expect(time(page)).toHaveText('02:20:01')
  await expect(range(page)).toHaveText('7.\u00a0april, 02:20–02:29')
  await expect(count(page)).toHaveText(/^\s*$/) // nothing is claimed before the list is here
  await expect(steps(page)).toHaveText(['Forrige', 'Neste'])
  const places = () => page.locator('.lv-body .lv-pair, .lv-slider, .lv-equal').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top))
  const placesAt = async (width: number) => {
    await page.setViewportSize({ width, height: 844 })
    return places()
  }
  const before = [await placesAt(195), await placesAt(390)] // 195 px is the same phone with everything at 200 %
  letThrough()
  await expect(count(page)).toHaveText('Bilde 1 av 40')
  expect([await placesAt(195), await placesAt(390)], 'nothing moves when the list comes').toEqual(before)
  await expect(page.locator('[aria-live], [role=status]'), 'a step says the time and the count, and nothing of a picture that is here').toHaveText(['02:20:01', 'Bilde 1 av 40', '']) // the last is for the marks

  const picture = page.getByRole('img')
  await expect(picture).toHaveJSProperty('naturalHeight', 960)
  await expect(picture).toHaveCSS('object-fit', 'contain')
  const box = (await picture.boundingBox())!
  expect([box.x, box.width, Math.round((box.width / box.height) * 100)]).toEqual([0, 390, 133]) // the place has the camera's own shape
  const seen: string[] = []
  for (let i = 0; i < 40; i++) {
    const second = 1 + i * 15 - (i === 20 ? 15 : 0)
    const shown = `02:${20 + Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`
    await expect(count(page)).toHaveText(`Bilde ${i + 1} av 40`)
    await expect(time(page)).toHaveText(shown)
    await expect(picture).toHaveAccessibleName(`Bilde fra fjøset, ${shown}`)
    seen.push((await picture.getAttribute('src'))!)
    if (i < 39) await next(page).tap()
  }
  expect(new Set(seen).size, 'each its own picture').toBe(40)
  await previous(page).tap()
  await expect(count(page)).toHaveText('Bilde 39 av 40')

  await page.goBack()
  await cell(page, '06:41').tap()
  await expect(range(page)).toHaveText('7.\u00a0april, 06:40–06:41')
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await page.goBack()
  await show(page)
  await cell(page, '06:45').tap() // whole, also when the day starts inside them
  await expect(count(page)).toHaveText('Bilde 2 av 2')
  await expect(time(page)).toHaveText('06:45:00')
})

test('the slider reaches any picture in one drag and with the keyboard, and with one picture it is hidden and nothing moves', async ({ page, barn }) => {
  await page.goto(barn.url)
  const start = Date.parse('2027-04-07T00:20:01Z')
  barn.fill(await barn.draw(page, '#345'), [start - 1_200_000, ...Array.from({ length: 40 }, (_, i) => start + i * 15_000)])
  await page.goto(`${barn.url}natta/2027-04-07T00:00Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await expect(slider(page)).toHaveCount(0)
  await expect(page.getByRole('img')).toBeVisible() // the first one ever seen gives the place its shape
  const buttons = await page.locator('.lv-equal').boundingBox()

  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 40')
  expect(await page.locator('.lv-equal').boundingBox()).toEqual(buttons)
  const { x, y, width, height } = (await slider(page).boundingBox())!
  expect([x, width, height]).toEqual([16, 358, 48])
  const thumb = (nth: number) => x + 14 + (width - 28) * ((nth - 1) / 39)
  await page.mouse.move(thumb(1), y + 24)
  await page.mouse.down()
  for (const [nth, shown] of [[40, '02:29:46'], [17, '02:24:01']] as const) {
    await page.mouse.move(thumb(nth), y + 24, { steps: 5 })
    await expect(count(page)).toHaveText(`Bilde ${nth} av 40`)
    await expect(time(page)).toHaveText(shown)
    await expect(page.getByRole('img')).toHaveAccessibleName(`Bilde fra fjøset, ${shown}`)
    await expect(slider(page)).toHaveAttribute('aria-valuetext', `${shown}, bilde ${nth} av 40`)
  }
  await page.mouse.up()
  for (const [key, nth] of [['ArrowRight', 18], ['ArrowLeft', 17], ['End', 40], ['ArrowRight', 40], ['Home', 1], ['ArrowUp', 2]] as const) {
    await page.keyboard.press(key)
    await expect(count(page), key).toHaveText(`Bilde ${nth} av 40`)
  }
  const live = page.locator('h1, #list')
  const says = (how: string) => expect.poll(() => live.evaluateAll((all) => all.map((one) => one.getAttribute('aria-live')))).toEqual([how, how])
  await says('off') // the slider says it itself
  await next(page).tap()
  await expect(slider(page), 'it follows the buttons').toHaveAttribute('aria-valuetext', '02:20:31, bilde 3 av 40')
  await says('polite')
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:20Z`)
})

test('the buttons go on into the ten minutes before and after, also across a gap, and «Natta» is still one step back', async ({ page, barn }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // a button that springs back is not where it stands
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), ['2027-04-06T04:41:19Z', // over 24 hours old
    '2027-04-06T21:41:00Z', '2027-04-07T00:19:46Z', '2027-04-07T00:20:01Z', '2027-04-07T00:29:46Z', '2027-04-07T00:30:01Z', '2027-04-07T00:30:16Z'].map(Date.parse))
  await page.goto(`${barn.url}natta`)
  await show(page, '02:20')
  const asked = asksFor(page, '/_serverFn/')
  await cell(page, '02:20').tap()
  const shows = async (address: string, shown: string, nth: string, minutes: string, buttons: string[]) => {
    await expect(steps(page)).toHaveText(buttons)
    await expect(page).toHaveURL(`${barn.url}natta/${address}`)
    await expect(page).toHaveTitle(`Bilder fra ${minutes.slice(0, 5)}, Lammevakt`)
    await expect(time(page)).toHaveText(shown)
    await expect(count(page)).toHaveText(nth)
    await expect(range(page)).toHaveText(`${address.startsWith('2027-04-06') ? 6 : 7}.\u00a0april, ${minutes}`)
    await expect(slider(page)).toHaveCount(nth.endsWith('av 1') ? 0 : 1)
  }
  await shows('2027-04-07T00:20Z', '02:20:01', 'Bilde 1 av 2', '02:20–02:29', ['Til 02:19', 'Neste'])
  await next(page).tap()
  await shows('2027-04-07T00:20Z', '02:29:46', 'Bilde 2 av 2', '02:20–02:29', ['Forrige', 'Til 02:30'])
  await next(page).tap()
  await shows('2027-04-07T00:30Z', '02:30:01', 'Bilde 1 av 2', '02:30–02:39', ['Til 02:29', 'Neste'])
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '02:30:01, bilde 1 av 2')
  await next(page).tap()
  await shows('2027-04-07T00:30Z', '02:30:16', 'Bilde 2 av 2', '02:30–02:39', ['Forrige', 'Neste'])
  const off = async (button: ReturnType<typeof next>) => {
    await expect(button).toBeDisabled()
    await expect(button).toHaveCSS('box-shadow', 'none')
    await expect(button).toHaveCSS('color', 'rgb(185, 194, 192)')
    const [before, shown] = [await button.boundingBox(), await time(page).textContent()]
    await button.tap({ force: true })
    expect(await button.boundingBox()).toEqual(before)
    await expect(time(page)).toHaveText(shown!)
  }
  await off(next(page))
  for (let i = 0; i < 2; i++) await previous(page).tap()
  await shows('2027-04-07T00:20Z', '02:29:46', 'Bilde 2 av 2', '02:20–02:29', ['Forrige', 'Til 02:30'])
  for (let i = 0; i < 2; i++) await previous(page).tap()
  await shows('2027-04-07T00:10Z', '02:19:46', 'Bilde 1 av 1', '02:10–02:19', ['Til 23:41', 'Til 02:20'])
  await previous(page).tap()
  await shows('2027-04-06T21:40Z', '23:41:00', 'Bilde 1 av 1', '23:40–23:49', ['Forrige', 'Til 02:19'])
  await off(previous(page))
  expect(asked, 'one for each ten minutes: 02:20 was here already, and 02:30 can have grown').toHaveLength(4)
  for (let i = 0; i < 2; i++) await next(page).tap()
  await shows('2027-04-07T00:20Z', '02:20:01', 'Bilde 1 av 2', '02:20–02:29', ['Til 02:19', 'Neste'])
  for (let i = 0; i < 2; i++) await previous(page).tap()
  await shows('2027-04-06T21:40Z', '23:41:00', 'Bilde 1 av 1', '23:40–23:49', ['Forrige', 'Til 02:19'])
  expect(asked, 'ten minutes that are over are asked for once').toHaveLength(4)

  await page.reload()
  await shows('2027-04-06T21:40Z', '23:41:00', 'Bilde 1 av 1', '23:40–23:49', ['Forrige', 'Til 02:19'])
  await page.goBack()
  await expect(page).toHaveURL(`${barn.url}natta`)
  await expect(cell(page, '02:20'), 'the one that was tapped').toBeFocused()
})

test('taps while the list is on its way are kept, and taken when it comes, also on into other ten minutes', async ({ page, barn }) => {
  await page.goto(barn.url)
  const start = Date.parse('2027-04-07T00:20:01Z')
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 16 }, (_, i) => start + (i - 4) * 150_000)) // four in each
  await page.goto(`${barn.url}natta`)
  await show(page, '02:20')
  await page.route('**/_serverFn/**', async (route) => {
    await new Promise((late) => setTimeout(late, 2_000))
    await route.continue()
  })
  const twoTaps = async (button: ReturnType<typeof next>, shown: string) => {
    for (let i = 0; i < 2; i++) await button.tap()
    await expect(count(page)).toHaveText(/^\s*$/)
    await expect(time(page)).toHaveText(shown)
    await expect(slider(page)).toHaveCount(0)
  }
  await cell(page, '02:20').tap()
  await twoTaps(next(page), '02:20:01')
  await expect(count(page)).toHaveText('Bilde 3 av 4')
  await expect(time(page)).toHaveText('02:25:01')

  await next(page).tap()
  await next(page).tap() // «Til 02:30»
  await twoTaps(next(page), '02:30:01')
  for (let i = 0; i < 3; i++) await next(page).tap() // five in all: one more than there are here
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:40Z`)
  await expect(count(page)).toHaveText('Bilde 2 av 4')
  await expect(time(page)).toHaveText('02:42:31')

  for (let i = 0; i < 9; i++) await previous(page).tap() // back through 02:30, which is here already
  await expect(time(page)).toHaveText('02:20:01')
  await previous(page).tap() // «Til 02:17»
  await twoTaps(previous(page), '02:17:31')
  await page.goBack()
  await page.waitForTimeout(2_500)
  await expect(page, 'a list that comes after the farmer has left moves nothing').toHaveURL(`${barn.url}natta`)
})

test('a list that has not come in 5 seconds says so where the count and the slider stand, nothing moves, and «Prøv igjen» brings it', async ({ page, barn }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // a button that springs back is not where it stands
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T00:20:01Z', '2027-04-07T00:20:16Z', '2027-04-07T00:30:01Z', '2027-04-07T00:30:16Z'].map(Date.parse))
  await page.goto(`${barn.url}natta`)
  await show(page, '02:20')
  const never = () => {} // never answered
  await page.route('**/_serverFn/**', never)
  await cell(page, '02:20').tap()
  await next(page).tap()
  const places = async () => {
    const all = []
    for (const [width, height] of [[180, 844], [195, 844], [264, 844], [300, 844], [320, 844], [390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height })
      all.push([width, await page.locator('.lv-shot, h1, .lv-body .lv-pair, .lv-equal').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()))])
    }
    await page.setViewportSize({ width: 390, height: 844 })
    return all
  }
  await expect(steps(page)).toHaveText(['Forrige', 'Neste'])
  const before = await places()
  await expect(next(page)).toBeEnabled()

  const again = page.getByRole('button', { name: /^Prøv/ })
  const failed = async (shown: string, minutes: string) => {
    await expect(count(page)).toHaveText('Får ikke hentet bildene', { timeout: 7_000 })
    for (const name of ['Forrige', 'Neste']) await expect(page.getByRole('button', { name })).toBeDisabled()
    await expect(time(page)).toHaveText(shown)
    await expect(range(page)).toHaveText(`7.\u00a0april, ${minutes}`)
    await expect(page.getByRole('img')).toHaveAccessibleName(`Bilde fra fjøset, ${shown}`)
    await expect(slider(page)).toHaveCount(0)
    expect(await again.boundingBox()).toMatchObject({ width: 358, height: 48 })
  }
  await failed('02:20:01', '02:20–02:29')
  expect(await places(), 'nothing moves').toEqual(before)
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**', never)
  const refused = (route: Route) => route.fulfill({ status: 502 })
  await page.route('**/_serverFn/**', refused)
  await again.tap()
  await expect(again).toHaveText('Prøver')
  await failed('02:20:01', '02:20–02:29')
  await expect(again).toHaveText('Prøv igjen')
  await page.unroute('**/_serverFn/**', refused)
  await again.tap()
  await expect(count(page), 'the tap kept before it failed is dropped').toHaveText('Bilde 1 av 2')
  await expect(time(page), 'the button is gone').toBeFocused()
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '02:20:01, bilde 1 av 2')
  await next(page).tap()
  await expect(count(page)).toHaveText('Bilde 2 av 2')

  await page.route('**/_serverFn/**', refused) // the same when the farmer goes on into the next
  await next(page).tap()
  await failed('02:30:01', '02:30–02:39')
  await page.unroute('**/_serverFn/**', refused)
  await again.tap()
  await expect(count(page)).toHaveText('Bilde 1 av 2')
  await previous(page).tap()
  await expect(time(page)).toHaveText('02:20:16')
})

test('a button into other ten minutes opens the nearest end of them, also when two pictures were numbered in the other order', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T00:19:00.000Z', '2027-04-07T00:19:59.020Z', '2027-04-07T00:19:59.000Z',
    '2027-04-07T00:20:01.020Z', '2027-04-07T00:20:01.000Z', '2027-04-07T00:21:00.000Z'].map(Date.parse))
  await page.goto(`${barn.url}natta/2027-04-07T00:10Z`)
  for (let i = 2; i <= 3; i++) {
    await next(page).tap()
    await expect(count(page)).toHaveText(`Bilde ${i} av 3`)
  }
  await next(page).tap()
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 3')
  await page.reload()
  await expect(count(page)).toHaveText('Bilde 1 av 3')
  await previous(page).tap()
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:10Z`)
  await expect(count(page)).toHaveText('Bilde 3 av 3')
})

test('a jump in the history between two ten minutes shows the ones in the address', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T00:20:01Z', '2027-04-07T00:21:01Z', '2027-04-07T01:00:01Z', '2027-04-07T01:10:01Z'].map(Date.parse))
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 2')
  await toNatta(page).tap()
  await cell(page, '03:00').tap()
  await next(page).tap() // «Til 03:10»: the same place in the history
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T01:10Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await page.evaluate(() => history.go(-2))
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(time(page)).toHaveText('02:20:01')
  await expect(count(page)).toHaveText('Bilde 1 av 2')
  await page.evaluate(() => history.go(2))
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T01:10Z`)
  await expect(time(page)).toHaveText('03:10:01')
  await expect(count(page)).toHaveText('Bilde 1 av 1')
})

test('on a phone on its side the picture fills its side, and all the rest is beside it without scrolling', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), ['2027-04-07T00:19:46Z', '2027-04-07T00:20:01Z', '2027-04-07T00:29:46Z', '2027-04-07T00:30:01Z'].map(Date.parse))
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(steps(page)).toHaveText(['Til 02:19', 'Neste'])
  await expectGoodPage(page)
  await next(page).tap()
  await expect(steps(page)).toHaveText(['Forrige', 'Til 02:30'])
  await expectGoodPage(page)
  await page.setViewportSize({ width: 844, height: 390 })
  const shot = (await page.locator('.lv-shot').boundingBox())!
  expect(shot).toMatchObject({ x: 0, y: 48 })
  expect(shot.width / shot.height).toBeCloseTo(16 / 9, 1)
  await expect(page.getByRole('img')).toBeInViewport({ ratio: 1 })
  for (const part of [time(page), slider(page), previous(page), next(page), page.getByRole('button', { name: 'Lam født' }), toNatta(page)]) {
    await expect(part).toBeInViewport({ ratio: 1 })
  }
  for (const part of [time(page), slider(page), previous(page), next(page)]) expect((await part.boundingBox())!.x).toBeGreaterThanOrEqual(shot.width)
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([844, 390])
  await expectAccessible(page, 'on its side')
  await page.setViewportSize({ width: 412, height: 400 }) // split screen: too narrow for a column beside the picture
  expect((await page.getByRole('img').boundingBox())!.y + (await page.getByRole('img').boundingBox())!.height, 'the picture is over the number').toBeLessThanOrEqual((await time(page).boundingBox())!.y)
})

/** Forty pictures from 02:20:01, 15 seconds apart, and one before them, opened on the first by the address, with the first three and the one before here. */
async function openForty(page: Page, barn: Barn) {
  await page.goto(barn.url)
  const start = Date.parse('2027-04-07T00:20:01Z')
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 41 }, (_, i) => start + (i - 1) * 15_000))
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 40')
  await page.waitForLoadState('networkidle')
}
const picture = (page: Page) => page.getByRole('img')
/** Puts the finger on the slider and moves it to a picture, past the ones between. The finger stays on it. */
async function drag(page: Page, from: number, to: number) {
  const { x, y, width } = (await slider(page).boundingBox())!
  const thumb = (nth: number) => x + 14 + (width - 28) * ((nth - 1) / 39)
  await page.mouse.move(thumb(from), y + 24)
  await page.mouse.down()
  await page.mouse.move(thumb(to), y + 24, { steps: 20 })
}

test('while a picture is slow the time, the count and the slider follow at once, and the old picture is dimmed with «Henter» on it', async ({ page, barn }) => {
  await openForty(page, barn)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  await drag(page, 1, 20)
  await expect(count(page)).toHaveText('Bilde 20 av 40')
  await expect(time(page)).toHaveText('02:24:46')
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '02:24:46, bilde 20 av 40')
  await page.mouse.up()
  const tag = page.getByText('Henter 02:24:46', { exact: true })
  await expect(tag).toBeVisible()
  await expect(picture(page), 'the name is of the picture, not of the time').toHaveAccessibleName(/^Bilde fra fjøset, 02:2[0-3]:\d\d$/)
  await expect(page.locator('.lv-drawn')).toHaveCSS('filter', 'grayscale(0.7) brightness(0.5)')
  await expectGoodPage(page)
  letThrough()
  await expect(picture(page)).toHaveAccessibleName('Bilde fra fjøset, 02:24:46')
  await expect(tag).toHaveCount(0)
  await expect(page.locator('.lv-drawn')).toHaveCSS('filter', 'none')
})

test('a picture that can’t be fetched has a dashed frame with «Prøv igjen», and the others can still be stepped to', async ({ page, barn }) => {
  await openForty(page, barn)
  let broken = ''
  let answers = false
  let tries = 0
  await page.route('**/bilde/**', (route) => {
    broken ||= route.request().url() // the first one asked for: the one after those that are here
    if (route.request().url() === broken) tries++
    return route.request().url() === broken && !answers ? route.fulfill({ status: 502 }) : route.continue()
  })
  for (let i = 0; i < 3; i++) await next(page).tap() // the first three are here
  const words = page.getByText('Får ikke hentet 02:20:46', { exact: true })
  const again = page.getByRole('button', { name: /^Prøv/ })
  await expect(words).toBeVisible()
  await expect(page.getByRole('alert'), 'a screen reader is told').toHaveText('Får ikke hentet 02:20:46')
  await expect(time(page)).toHaveText('02:20:46')
  await expect(count(page)).toHaveText('Bilde 4 av 40')
  await expect(picture(page)).toHaveCount(0)
  await expect(page.locator('.lv-tag')).toHaveCount(0)
  await expectGoodPage(page)
  for (const [width, height] of [[160, 844], [180, 844], [195, 844], [320, 844], [390, 844], [844, 390], [500, 280]]) {
    await page.setViewportSize({ width, height })
    const frame = (await page.locator('.lv-none').boundingBox())!
    for (const part of [words, again]) {
      const box = (await part.boundingBox())!
      expect(box.y, `inside the frame at ${width} px`).toBeGreaterThan(frame.y)
      expect(box.y + box.height, `inside the frame at ${width} px`).toBeLessThan(frame.y + frame.height)
      expect(box.x, `inside the frame at ${width} px`).toBeGreaterThan(frame.x)
      expect(box.x + box.width, `inside the frame at ${width} px`).toBeLessThan(frame.x + frame.width)
    }
    expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  }
  await page.setViewportSize({ width: 390, height: 844 })

  await next(page).tap()
  await expect(picture(page)).toHaveAccessibleName('Bilde fra fjøset, 02:21:01')
  await page.waitForLoadState('networkidle')
  expect(tries, 'once ahead and once when it was wanted, not each time it is near').toBe(2)
  await previous(page).tap()
  await expect(words).toBeVisible()
  await again.tap()
  await expect(again).toHaveText('Prøver')
  await expect(again).toHaveText('Prøv igjen')
  answers = true
  await again.tap()
  await expect(picture(page)).toHaveAccessibleName('Bilde fra fjøset, 02:20:46')
  await expect(words).toHaveCount(0)
  await expect(time(page), 'the button is gone').toBeFocused()
})

test('a picture that stands still counts as not fetched after 20 seconds, and is shown all the same if it comes', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await openForty(page, barn)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.continue()
  })
  const asked = asksFor(page, '/bilde/')
  for (let i = 0; i < 3; i++) await next(page).tap()
  await expect(page.getByText('Henter 02:20:46', { exact: true })).toBeVisible()
  await expect(page.getByText('Får ikke hentet 02:20:46', { exact: true })).toBeVisible({ timeout: 22_000 })
  await page.waitForTimeout(500) // for any it should not have asked for
  expect(asked, 'it has the link to itself for as long as it is on its way').toHaveLength(1)
  letThrough()
  await expect(picture(page)).toHaveAccessibleName('Bilde fra fjøset, 02:20:46')
  await expect.poll(() => asked.length, 'then the next two; the previous one is here').toBe(3)
})

test('on a slow link the picture wanted does not wait for those passed by or fetched ahead', async ({ page, barn }) => {
  const size = (await barn.draw(page, '#345')).length
  await openForty(page, barn)
  const network = await page.context().newCDPSession(page)
  await network.send('Network.enable')
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: size / 1.5, uploadThroughput: -1 }) // 1.5 seconds for each
  for (let i = 0; i < 15; i++) {
    await next(page).tap()
    await page.waitForTimeout(100)
  }
  await expect(time(page)).toHaveText('02:23:46')
  await expect(picture(page), '15 quick taps').toHaveAccessibleName('Bilde fra fjøset, 02:23:46', { timeout: 3_500 })
  await page.waitForTimeout(300) // those ahead have started
  for (let i = 0; i < 2; i++) await next(page).tap()
  await expect(picture(page), 'a step past the next one').toHaveAccessibleName('Bilde fra fjøset, 02:24:16', { timeout: 3_000 })
})

test('opened by its address without contact the page says which ten minutes it can’t show, in a dashed frame', async ({ page, barn }) => {
  await page.goto(barn.url)
  await page.route('**/_serverFn/**', (route) => route.fulfill({ status: 502 }))
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(count(page)).toHaveText('Får ikke hentet bildene')
  await expect(page.locator('.lv-none')).toBeVisible()
  await expect(range(page)).toHaveText('7.\u00a0april, 02:20–02:29')
  await expectGoodPage(page)
})

test('stepping forward on a normal link never shows «Henter», each picture comes once, and a drag fetches only where the finger rests', async ({ page, barn }) => {
  const downloads = await downloadsOf(page)
  const network = await page.context().newCDPSession(page)
  await network.send('Network.enable')
  await openForty(page, barn)
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 50, downloadThroughput: 10_000_000 / 8, uploadThroughput: -1 })
  await expect.poll(() => downloads, 'the first one, the next two and the one before').toHaveLength(4)
  await page.evaluate(() => {
    const said = ((window as any).said = [] as string[])
    new MutationObserver(() => document.querySelectorAll('.lv-tag').forEach((tag) => said.push(tag.textContent!))).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  for (let i = 2; i <= 12; i++) {
    await next(page).tap()
    await expect(count(page)).toHaveText(`Bilde ${i} av 40`)
    await expect(picture(page)).toHaveJSProperty('naturalHeight', 960)
    await page.waitForTimeout(400) // a look at each
  }
  expect(await page.evaluate(() => (window as any).said)).toEqual([])
  expect(downloads, 'one for each step').toHaveLength(15)

  await drag(page, 12, 38)
  await expect(picture(page)).toHaveAccessibleName('Bilde fra fjøset, 02:29:16')
  await page.waitForTimeout(1_500) // for any it should not have asked for
  await page.mouse.up()
  expect(await page.evaluate(() => (window as any).said.length), 'the watch works').toBeGreaterThan(0)
  expect(downloads, 'the one under the finger, the next two and the previous one').toHaveLength(19)
  expect(new Set(downloads).size, 'each once').toBe(19)
})

test.describe('the night the clocks go back', () => {
  test.beforeEach(({ barn }) => barn.setClock('2027-10-31T05:00:00Z'))

  test('ten minutes that have not started are whole, and the ones that run end now', async ({ page, barn }) => {
    for (const [address, minutes] of [['2027-10-31T05:10Z', '06:10–06:19'], ['2027-10-31T05:00Z', '06:00–06:09'], ['2027-10-31T04:50Z', '05:50–05:59']]) {
      await page.goto(`${barn.url}natta/${address}`)
      await expect(range(page)).toHaveText(`31.\u00a0oktober, ${minutes}`)
    }
  })

  test('each 02:20 has its own address, a reload opens the same one, and another address is no page', async ({ page, barn }) => {
    await page.goto(barn.url)
    barn.fill(await barn.draw(page, '#345'), ['2027-10-31T00:21:11Z', '2027-10-31T01:21:22Z'].map(Date.parse))
    for (const [nth, address, shown] of [[0, '2027-10-31T01:20Z', '02:21:22'], [1, '2027-10-31T00:20Z', '02:21:11']] as const) {
      await page.goto(`${barn.url}natta`)
      await show(page)
      await cell(page, '02:21').nth(nth).tap()
      await expect(page).toHaveURL(`${barn.url}natta/${address}`)
      for (const open of [() => page.reload(), () => page.goto('about:blank').then(() => page.goto(`${barn.url}natta/${address}`))]) {
        await open()
        await expect(time(page)).toHaveText(shown)
        await expect(count(page)).toHaveText('Bilde 1 av 1')
        await expect(range(page)).toHaveText('31.\u00a0oktober, 02:20–02:29')
      }
    }
    for (const wrong of ['2027-10-31T00:25Z', '2027-02-30T00:20Z', '2027-10-31T00:20', '2027-10-31', '0000-01-01T00:00Z', '02:20', 'x']) {
      expect((await page.goto(`${barn.url}natta/${wrong}`))!.status(), wrong).toBe(404)
      await expect(page.getByRole('main').getByRole('heading')).toHaveText('Siden finnes ikke.')
      await expect(page).toHaveTitle('Siden finnes ikke, Lammevakt')
    }
  })
})

test('«Natta» and the phone’s own back lead to the same place and the same picture, and Natta is not asked for again', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 1_440 }, (_, i) => NOW - (1_440 - i) * 60_000))
  await page.setViewportSize({ width: 390, height: 400 }) // so low that the ten minutes can be scrolled too
  await page.getByRole('link', { name: 'Natta' }).tap()
  await show(page, '02:20')
  const answers: Response[] = []
  page.on('response', (answer) => {
    if (new URL(answer.url()).pathname.startsWith('/_serverFn/')) answers.push(answer)
  })
  const back = [() => toNatta(page).tap(), () => page.goBack()]
  for (const [i, goBack] of back.entries()) {
    await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'end' }))
    await page.locator('.lv-main-part').evaluate((main) => main.scrollBy(0, 37))
    const place = await scrolled(page)
    expect(place).toBeGreaterThan(500)
    await cell(page, '02:20').tap()
    await expect(count(page)).toHaveText('Bilde 1 av 10')
    expect(await scrolled(page)).toBe(0)
    for (let step = 0; step < 3; step++) await next(page).tap()
    await expect(count(page)).toHaveText('Bilde 4 av 10')
    await goBack()
    await expect(cell(page, '02:20')).toBeFocused()
    await expect.poll(() => scrolled(page)).toBe(place)
    await page.waitForLoadState('networkidle')
    expect(answers, 'one question for the ten minutes, none for Natta').toHaveLength(i + 1)
  }
  expect((await answers[0].text()).match(/[0-9a-f]{32}/g), 'those pictures and the one on each side').toHaveLength(12)
  await page.goBack()
  await expect(time(page)).toHaveText('Fjøset') // nothing was added to the history

  // After a reload Natta is not known any more, and it still finds the place and the picture.
  for (const goBack of back) {
    await page.goto(`${barn.url}natta`)
    await show(page, '02:20')
    await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'end' }))
    await page.locator('.lv-main-part').evaluate((main) => main.scrollBy(0, 37))
    const place = await scrolled(page)
    await cell(page, '02:20').tap()
    await page.reload()
    await expect(count(page)).toHaveText('Bilde 1 av 10')
    await goBack()
    await expect(cell(page, '02:20')).toBeFocused()
    expect(await scrolled(page)).toBe(place)
  }
  await page.goto('about:blank')
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await toNatta(page).tap()
  await expect(cell(page, '02:20')).toBeFocused()
  await expect(cell(page, '02:20')).toBeInViewport()
})

test('each picture is downloaded once, on the way back to Natta and through ten minutes too, also when the browser has let go of all it may', async ({ page, barn }) => {
  // «Fjøset» is never opened here: it downloads the newest picture for itself, now and then after the count has begun.
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 1_440 }, (_, i) => NOW - (1_440 - i) * 60_000))
  const downloads = await downloadsOf(page)
  const drawn = () => expect.poll(() => page.locator('main img').evaluateAll((all) => all.length > 0 && all.every((img) => (img as HTMLImageElement).naturalHeight === 960))).toBe(true)
  await page.goto(`${barn.url}natta`)
  await show(page, '02:20')
  await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'center' }))
  await expect(cell(page, '02:20').getByRole('img')).toBeVisible()
  await drawn()
  await page.waitForLoadState('networkidle')
  const small = downloads.length
  expect(small, 'the small pictures near the screen').toBeGreaterThan(20)

  for (const visit of ['first', 'second']) {
    await expect.poll(() => page.evaluate(() => document.getAnimations().length), 'a tap in the middle of a move would make the test scroll the page itself').toBe(0)
    await cell(page, '02:20').tap()
    for (let i = 1; i <= 10; i++) {
      await expect(count(page)).toHaveText(`Bilde ${i} av 10`)
      await drawn()
      if (i < 10) await next(page).tap()
    }
    await forget(page)
    for (let i = 9; i >= 1; i--) {
      await previous(page).tap()
      await expect(count(page)).toHaveText(`Bilde ${i} av 10`)
      await drawn()
    }
    await forget(page)
    await page.goBack()
    await expect(cell(page, '02:20')).toBeFocused()
    await drawn()
    await page.waitForLoadState('networkidle')
    expect(downloads.length - small, `${visit} visit: the nine that Natta did not have, and the one before them`).toBe(10)
  }
  expect(new Set(downloads).size, 'each picture once').toBe(downloads.length)
})

test('a small picture still on its way when ten minutes are opened is not downloaded again on the way back', async ({ page, barn }) => {
  await page.goto(barn.url)
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, Array.from({ length: 12 }, (_, i) => NOW - (12 - i) * 600_000))
  const downloads = await downloadsOf(page)
  const network = await page.context().newCDPSession(page)
  await network.send('Network.enable')
  const speed = (downloadThroughput: number) => network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput, uploadThroughput: -1 })
  await page.goto(barn.url)
  await page.waitForLoadState('networkidle')
  downloads.length = 0
  await speed(picture.length * 4) // three seconds for them all
  await page.getByRole('link', { name: 'Natta' }).tap()
  await expect(page.locator('img')).toHaveCount(12)
  await cell(page, '06:31').tap()
  await expect(time(page)).toHaveText('06:31:20')
  expect(downloads.length, 'some are still on their way').toBeLessThan(12)
  await expect.poll(() => downloads.length, { timeout: 10_000 }).toBe(12)
  await forget(page)
  await page.goBack()
  await expect.poll(() => page.locator('img').evaluateAll((all) => all.filter((img) => (img as HTMLImageElement).naturalHeight === 960).length)).toBe(12)
  await page.waitForLoadState('networkidle')
  expect(downloads, 'none came twice').toHaveLength(12)
})

test('the page for ten minutes does not stay in the phone when it is left, though its pictures do', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 2_420_000, NOW - 1_220_000, NOW - 20_000])
  await page.goto(`${barn.url}natta`)
  for (const shown of ['06:01', '06:21', '06:41']) {
    await cell(page, shown).tap()
    await expect(page.locator('.lv-shot img')).toHaveAccessibleName(new RegExp(shown))
    await page.goBack()
    await expect(cell(page, shown)).toBeFocused()
  }
  expect(await inMemory(page, 'HTMLElement', "(all) => all.filter((one) => !Object.hasOwn(one, 'constructor') && one.matches('.lv-equal')).length")).toBeLessThanOrEqual(1) // React keeps the last one for a while
})

test('leaving Natta lets go of its pictures, small and large, so they do not stay in the phone', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 3_640_000, NOW - 3_620_000, NOW - 20_000]) // two in the ten minutes from 05:40
  await page.goto(`${barn.url}natta`)
  await expect(page.locator('img')).toHaveCount(2)
  await cell(page, '05:40').tap()
  await next(page).tap()
  await expect(count(page)).toHaveText('Bilde 2 av 2')
  await expect.poll(() => picturesInMemory(page), 'two small and one large').toBe(3)
  await page.goBack()
  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset', level: 1 })).toBeVisible()
  await expect.poll(() => picturesInMemory(page), 'none when Natta is left').toBe(0)
})

test('the phone taken up on ten minutes asks for the day then, so going back asks for nothing and the farmer is not moved again', async ({ page, barn }) => {
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, [NOW - 20_000])
  const asked = asksFor(page, '/_serverFn/')
  await page.goto(`${barn.url}natta/2027-04-07T04:40Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await takeUp(page)
  await page.waitForTimeout(500)
  expect(asked, 'no day is wanted before Natta is shown').toHaveLength(1)

  await toNatta(page).tap()
  await cell(page, '06:41').tap()
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  expect(asked, 'its ten minutes twice, the day and the marks').toHaveLength(4)
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [Date.parse('2027-04-07T05:11:00Z')])
  await dayComes(page)
  await page.goBack()
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 07:12')
  await expect(cell(page, '06:41')).toBeFocused()
  await page.waitForTimeout(500)
  expect(asked, 'the day and the marks, none on the way back').toHaveLength(6)

  await cell(page, '07:11').focus()
  barn.setClock('2027-04-07T05:13:00+00:00')
  await takeUp(page)
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 07:13')
  await expect(cell(page, '07:11'), 'a newer day does not take the focus back').toBeFocused()
})

test('back in a newer day the opened picture stands where it stood, with the focus. Has it left the day, the focus is on «Natta»', async ({ page, barn }) => {
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, Array.from({ length: 144 }, (_, i) => NOW - (144 - i) * 600_000))
  await page.goto(`${barn.url}natta`)
  await show(page, '02:21')
  const opened = cell(page, '02:21')
  const top = () => opened.evaluate((link) => Math.round(link.getBoundingClientRect().top))
  let now = NOW
  const threeHours = async () => {
    barn.fill(picture, Array.from({ length: 18 }, (_, i) => now + i * 600_000))
    now += 3 * 3_600_000
    barn.setClock(new Date(now).toISOString())
    await dayComes(page)
  }
  for (const [block, goBack] of [['center', () => page.goBack()], ['end', () => toNatta(page).tap()]] as const) {
    await opened.evaluate((link, block) => link.scrollIntoView({ block }), block)
    const before = await top()
    await opened.tap()
    await expect(count(page)).toHaveText('Bilde 1 av 1')
    await threeHours()
    await goBack()
    await expect(opened).toBeFocused()
    await page.waitForTimeout(300) // the router has done its own scrolling too
    expect(Math.abs(await top() - before), `${block}, to the pixel`).toBeLessThanOrEqual(1)
  }

  await show(page) // the whole day
  await page.locator('a.lv-cell').last().tap()
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await threeHours()
  await page.goBack()
  const heading = page.getByRole('heading', { name: 'Natta', level: 1 })
  await expect(heading).toBeFocused()
  await page.waitForTimeout(300)
  await expect(heading).toBeInViewport()
})

test('Natta opened again after a question without an answer asks again', async ({ page, barn }) => {
  barn.fill(await barn.draw(page, '#345'), [NOW - 20_000])
  await page.goto(`${barn.url}natta/2027-04-07T04:40Z`)
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await page.route('**/_serverFn/**', (route) => route.fulfill({ status: 502 }))
  await toNatta(page).tap()
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Får ikke kontakt med Lammevakt.')
  await page.goBack()
  await expect(toNatta(page)).toBeVisible()
  await page.unroute('**/_serverFn/**')
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await toNatta(page).tap()
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Henter natta')
  letThrough()
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Natta er hentet, til 06:41')
  await expect(cell(page, '06:41')).toBeFocused()
})

test('the walk from Natta and back works with the keyboard alone, at every width', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 30_000, NOW - 20_000, NOW - 10_000])
  await page.goto(`${barn.url}natta`)
  await expect(cell(page, '06:40')).toBeVisible()
  await expectGoodPage(page)
  await page.keyboard.press('Tab')
  await expect(cell(page, '06:40')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(count(page)).toHaveText('Bilde 1 av 3')
  await expect(time(page)).toBeFocused()
  await expectGoodPage(page) // «Forrige» leads nowhere here
  await page.keyboard.press('Tab')
  await expect(slider(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(previous(page)).toBeFocused()
  await page.keyboard.press('Tab')
  for (const shown of ['Bilde 2 av 3', 'Bilde 3 av 3', 'Bilde 3 av 3']) {
    await page.keyboard.press('Enter')
    await expect(count(page)).toHaveText(shown)
    await expect(next(page)).toBeFocused()
  }
  for (const target of [toNatta(page), slider(page), previous(page), next(page)]) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab')
  await expect(toNatta(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(cell(page, '06:40')).toBeFocused()
})

test('a press on a picture in Natta answers with its tone, also with reduced motion', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 20_000])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${barn.url}natta`)
  await cell(page, '06:41').hover()
  await page.mouse.down()
  await expect(cell(page, '06:41')).toHaveCSS('filter', 'brightness(1.2)')
  await expect(cell(page, '06:41')).toHaveCSS('transform', 'none')
})
