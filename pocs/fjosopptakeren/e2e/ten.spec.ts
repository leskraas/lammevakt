import { expect, type Page, type Response } from '@playwright/test'
import { asksFor, downloadsOf, expectGoodPage, forget, takeUp, test } from './barn'

// 06:41 in Norway, and the phone may be set to anything.
test.use({ timezoneId: 'Pacific/Auckland' })
const CLOCK = '2027-04-07T04:41:20Z'
const NOW = Date.parse(CLOCK)
test.beforeEach(({ barn }) => barn.setClock(CLOCK))

const cell = (page: Page, time: string) => page.getByRole('link', { name: `Bilder fra ${time}`, exact: true })
const previous = (page: Page) => page.getByRole('button', { name: 'Forrige' })
const next = (page: Page) => page.getByRole('button', { name: 'Neste' })
const count = (page: Page) => page.getByRole('status')
const time = (page: Page) => page.getByRole('heading', { level: 1 })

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
  await expect(cell(page, '02:20')).toBeVisible()

  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await cell(page, '02:20').tap()
  await expect(page).toHaveURL(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(page).toHaveTitle('Bilder fra 02:20, Fjøset')
  await expect(time(page)).toHaveText('02:20:01')
  await expect(page.getByText('02:20–02:30', { exact: true })).toBeVisible()
  await expect(count(page)).toHaveText(/^\s*$/) // nothing is claimed before the list is here
  for (const button of [previous(page), next(page)]) await expect(button).toBeDisabled()
  const places = () => page.locator('.lv-facts, .steps').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top))
  const placesAt = async (width: number) => {
    await page.setViewportSize({ width, height: 844 })
    return places()
  }
  const before = [await placesAt(195), await placesAt(390)] // 195 px is the same phone with everything at 200 %
  letThrough()
  await expect(count(page)).toHaveText('Bilde 1 av 40')
  expect([await placesAt(195), await placesAt(390)], 'nothing moves when the list comes').toEqual(before)
  await expect(page.locator('[aria-live], [role=status]'), 'a step says the time and the count').toHaveText(['02:20:01', 'Bilde 1 av 40'])

  const picture = page.getByRole('img')
  await expect(picture).toHaveJSProperty('naturalHeight', 960)
  await expect(picture).toHaveCSS('object-fit', 'contain')
  const box = (await picture.boundingBox())!
  expect([box.x, box.width, Math.round((box.width / box.height) * 100)]).toEqual([0, 390, 178])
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
  await expect(next(page)).toBeDisabled()
  await expect(next(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await previous(page).tap()
  await expect(count(page)).toHaveText('Bilde 39 av 40')

  await page.goBack()
  await cell(page, '06:41').tap()
  await expect(page.getByText('06:40–06:41', { exact: true })).toBeVisible()
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  await page.goBack()
  await cell(page, '06:45').tap() // whole, also when the day starts inside them
  await expect(count(page)).toHaveText('Bilde 2 av 2')
  await expect(time(page)).toHaveText('06:45:00')
})

test('a picture on its way leaves its box empty, never the last one under a new time', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 20_000, NOW - 10_000])
  await page.goto(`${barn.url}natta/2027-04-07T04:40Z`)
  await expect(page.getByRole('img')).toHaveJSProperty('naturalHeight', 960)
  await page.route('**/bilde/**', () => {})
  await next(page).tap()
  await expect(time(page)).toHaveText('06:41:10')
  const box = (await page.getByRole('img').boundingBox())!
  const onScreen = await page.screenshot({ clip: { x: box.x + box.width / 2, y: box.y + box.height / 2, width: 1, height: 1 } })
  const colour = await page.evaluate(async (png) => {
    const pen = document.createElement('canvas').getContext('2d')!
    pen.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), 0, 0)
    return [...pen.getImageData(0, 0, 1, 1).data]
  }, onScreen.toString('base64'))
  expect(colour, 'the page’s own black').toEqual([0x11, 0x14, 0x12, 255])
})

test.describe('the night the clocks go back', () => {
  test.beforeEach(({ barn }) => barn.setClock('2027-10-31T05:00:00Z'))

  test('ten minutes that have not started are whole, and the ones that run end now', async ({ page, barn }) => {
    for (const [address, range] of [['2027-10-31T05:10Z', '06:10–06:20'], ['2027-10-31T05:00Z', '06:00–06:10'], ['2027-10-31T04:50Z', '05:50–06:00']]) {
      await page.goto(`${barn.url}natta/${address}`)
      await expect(page.getByText(range, { exact: true })).toBeVisible()
    }
  })

  test('each 02:20 has its own address, a reload opens the same one, and another address is no page', async ({ page, barn }) => {
    await page.goto(barn.url)
    barn.fill(await barn.draw(page, '#345'), ['2027-10-31T00:21:11Z', '2027-10-31T01:21:22Z'].map(Date.parse))
    for (const [nth, address, shown] of [[0, '2027-10-31T01:20Z', '02:21:22'], [1, '2027-10-31T00:20Z', '02:21:11']] as const) {
      await page.goto(`${barn.url}natta`)
      await cell(page, '02:21').nth(nth).tap()
      await expect(page).toHaveURL(`${barn.url}natta/${address}`)
      for (const open of [() => page.reload(), () => page.goto('about:blank').then(() => page.goto(`${barn.url}natta/${address}`))]) {
        await open()
        await expect(time(page)).toHaveText(shown)
        await expect(count(page)).toHaveText('Bilde 1 av 1')
        await expect(page.getByText('02:20–02:30', { exact: true })).toBeVisible()
      }
    }
    for (const wrong of ['2027-10-31T00:25Z', '2027-02-30T00:20Z', '2027-10-31T00:20', '2027-10-31', '0000-01-01T00:00Z', '02:20', 'x']) {
      expect((await page.goto(`${barn.url}natta/${wrong}`))!.status(), wrong).toBe(404)
      await expect(time(page)).toHaveText('Siden finnes ikke')
      await expect(page).toHaveTitle('Siden finnes ikke, Fjøset')
    }
  })
})

test('«Natta» and the phone’s own back lead to the same place and the same picture, and Natta is not asked for again', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 1_440 }, (_, i) => NOW - (1_440 - i) * 60_000))
  await page.setViewportSize({ width: 390, height: 400 }) // so low that the ten minutes can be scrolled too
  await page.getByRole('link', { name: 'Se natta' }).tap()
  await expect(cell(page, '02:20')).toBeVisible()
  const answers: Response[] = []
  page.on('response', (answer) => {
    if (new URL(answer.url()).pathname.startsWith('/_serverFn/')) answers.push(answer)
  })
  const back = [() => page.getByRole('link', { name: 'Natta', exact: true }).tap(), () => page.goBack()]
  for (const [i, goBack] of back.entries()) {
    await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'end' }))
    await page.evaluate(() => scrollBy(0, 37))
    const place = await page.evaluate(() => scrollY)
    expect(place).toBeGreaterThan(500)
    await cell(page, '02:20').tap()
    await expect(count(page)).toHaveText('Bilde 1 av 10')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    for (let step = 0; step < 3; step++) await next(page).tap()
    await expect(count(page)).toHaveText('Bilde 4 av 10')
    await goBack()
    await expect(cell(page, '02:20')).toBeFocused()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(place)
    await page.waitForLoadState('networkidle')
    expect(answers, 'one question for the ten minutes, none for Natta').toHaveLength(i + 1)
  }
  expect((await answers[0].text()).match(/[0-9a-f]{32}/g), 'those pictures only').toHaveLength(10)
  await page.goBack()
  await expect(time(page)).toHaveText('Fjøset') // nothing was added to the history

  // After a reload Natta is not known any more, and it still finds the place and the picture.
  for (const goBack of back) {
    await page.goto(`${barn.url}natta`)
    await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'end' }))
    await page.evaluate(() => scrollBy(0, 37))
    const place = await page.evaluate(() => scrollY)
    await cell(page, '02:20').tap()
    await page.reload()
    await expect(count(page)).toHaveText('Bilde 1 av 10')
    await goBack()
    await expect(cell(page, '02:20')).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(place)
  }
  await page.goto('about:blank')
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await page.getByRole('link', { name: 'Natta', exact: true }).tap()
  await expect(cell(page, '02:20')).toBeFocused()
  await expect(cell(page, '02:20')).toBeInViewport()
})

test('each picture is downloaded once, on the way back to Natta and through ten minutes too, also when the browser has let go of all it may', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), Array.from({ length: 1_440 }, (_, i) => NOW - (1_440 - i) * 60_000))
  const downloads = await downloadsOf(page)
  const drawn = () => expect.poll(() => page.getByRole('img').evaluateAll((all) => all.length > 0 && all.every((img) => (img as HTMLImageElement).naturalHeight === 960))).toBe(true)
  await page.goto(`${barn.url}natta`)
  await cell(page, '02:20').evaluate((link) => link.scrollIntoView({ block: 'center' }))
  await expect(cell(page, '02:20').getByRole('img')).toBeVisible()
  await drawn()
  await page.waitForLoadState('networkidle')
  const small = downloads.length
  expect(small, 'the small pictures near the screen').toBeGreaterThan(20)

  for (const visit of ['first', 'second']) {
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
    expect(downloads.length - small, `${visit} visit: the nine that Natta did not have`).toBe(9)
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
  await page.getByRole('link', { name: 'Se natta' }).tap()
  await expect(page.getByRole('img')).toHaveCount(12)
  await cell(page, '06:31').tap()
  await expect(time(page)).toHaveText('06:31:20')
  expect(downloads.length, 'some are still on their way').toBeLessThan(12)
  await expect.poll(() => downloads.length, { timeout: 10_000 }).toBe(12)
  await forget(page)
  await page.goBack()
  await expect.poll(() => page.getByRole('img').evaluateAll((all) => all.filter((img) => (img as HTMLImageElement).naturalHeight === 960).length)).toBe(12)
  await page.waitForLoadState('networkidle')
  expect(downloads, 'none came twice').toHaveLength(12)
})

test('leaving Natta lets go of its pictures, small and large, so they do not stay in the phone', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 3_640_000, NOW - 3_620_000, NOW - 20_000]) // two in the ten minutes from 05:40, and Fjøset has the newest
  const downloads = await downloadsOf(page)
  const walk = async () => {
    await cell(page, '05:40').tap()
    await next(page).tap()
    await expect(count(page)).toHaveText('Bilde 2 av 2')
    await expect.poll(() => new Set(downloads).size, 'two small and one large').toBe(3)
  }
  await page.goto(`${barn.url}natta`)
  await walk()
  await page.goBack()
  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('img')).toBeVisible()
  await forget(page)
  downloads.length = 0
  await page.getByRole('link', { name: 'Se natta' }).tap()
  await walk()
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

  await page.getByRole('link', { name: 'Natta', exact: true }).tap()
  await cell(page, '06:41').tap()
  await expect(count(page)).toHaveText('Bilde 1 av 1')
  expect(asked).toHaveLength(3)
  barn.setClock('2027-04-07T05:12:00+00:00')
  barn.fill(picture, [Date.parse('2027-04-07T05:11:00Z')])
  await dayComes(page)
  await page.goBack()
  await expect(page.locator('.sub')).toHaveText('Siste døgn til 07:12')
  await expect(cell(page, '06:41')).toBeFocused()
  await page.waitForTimeout(500)
  expect(asked, 'one for the day, none on the way back').toHaveLength(4)

  await cell(page, '07:11').focus()
  barn.setClock('2027-04-07T05:13:00+00:00')
  await takeUp(page)
  await expect(page.locator('.sub')).toHaveText('Siste døgn til 07:13')
  await expect(cell(page, '07:11'), 'a newer day does not take the focus back').toBeFocused()
})

test('back in a newer day the opened picture stands where it stood, with the focus. Has it left the day, the focus is on «Natta»', async ({ page, barn }) => {
  const picture = await barn.draw(page, '#345')
  barn.fill(picture, Array.from({ length: 144 }, (_, i) => NOW - (144 - i) * 600_000))
  await page.goto(`${barn.url}natta`)
  const opened = cell(page, '02:21')
  const top = () => opened.evaluate((link) => Math.round(link.getBoundingClientRect().top))
  let now = NOW
  const threeHours = async () => {
    barn.fill(picture, Array.from({ length: 18 }, (_, i) => now + i * 600_000))
    now += 3 * 3_600_000
    barn.setClock(new Date(now).toISOString())
    await dayComes(page)
  }
  for (const [block, goBack] of [['center', () => page.goBack()], ['end', () => page.getByRole('link', { name: 'Natta', exact: true }).tap()]] as const) {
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

  await page.getByRole('listitem').last().getByRole('link').tap()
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
  const toNatta = page.getByRole('link', { name: 'Natta', exact: true })
  await page.route('**/_serverFn/**', (route) => route.fulfill({ status: 502 }))
  await toNatta.tap()
  await expect(page.getByRole('status')).toHaveText('Får ikke kontakt med Lammevakt')
  await page.goBack()
  await expect(toNatta).toBeVisible()
  await page.unroute('**/_serverFn/**')
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await toNatta.tap()
  await expect(page.getByRole('status')).toHaveText('Henter natta')
  letThrough()
  await expect(page.locator('.sub')).toHaveText('Siste døgn til 06:41')
  await expect(cell(page, '06:41')).toBeFocused()
})

test('the walk from Natta and back works with the keyboard alone, at every width', async ({ page, barn }) => {
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [NOW - 30_000, NOW - 20_000, NOW - 10_000])
  await page.goto(`${barn.url}natta`)
  await expect(cell(page, '06:40')).toBeVisible()
  await expectGoodPage(page)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(cell(page, '06:40')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(count(page)).toHaveText('Bilde 1 av 3')
  await expect(time(page)).toBeFocused()
  await expectGoodPage(page) // «Forrige» leads nowhere here
  await page.keyboard.press('Tab')
  await expect(previous(page)).toBeFocused()
  await page.keyboard.press('Tab')
  for (const shown of ['Bilde 2 av 3', 'Bilde 3 av 3', 'Bilde 3 av 3']) {
    await page.keyboard.press('Enter')
    await expect(count(page)).toHaveText(shown)
    await expect(next(page)).toBeFocused()
  }
  for (const target of [page.getByRole('link', { name: 'Natta', exact: true }), previous(page), next(page)]) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('link', { name: 'Natta', exact: true })).toBeFocused()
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
  await expect(cell(page, '06:41')).toHaveCSS('background-color', 'rgb(58, 68, 59)')
  await expect(cell(page, '06:41')).toHaveCSS('transform', 'none')
})
