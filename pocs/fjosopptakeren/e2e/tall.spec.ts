import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, takeUp, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const amber = 'rgb(255, 180, 61)'
/** A list's rows as they read: the name with its labels, the gap, and the four numbers. */
const rows = (page: Page, list: number) =>
  page.locator('.tall ul').nth(list).locator('.lv-day').evaluateAll((all) =>
    all.map((row) => [...row.querySelectorAll('h3, p, dd')].map((part) => part.textContent!.replace(/\s/g, ' ')).join(' | ')))

// Every expected number here is worked out by hand from the pictures, never by the app's own code.
test('the known set: from «Fjøset» to the numbers, and each one is what the uploaded pictures give by hand', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-04-05T12:00+02:00', 300], ['2027-04-05T18:00+02:00', 100], ['2027-04-05T23:30+02:00', 200],
    ['2027-04-06T00:30+02:00', 100], ['2027-04-06T01:30+02:00', 300], ['2027-04-06T21:30+02:00', 200], ['2027-04-07T05:00+02:00', 400],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T13:00+02:00')

  await page.goto(barn.url)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(page.locator('.lv-num')).toHaveText('7 t største hull om natta')
  await expect(page.locator('h1')).toBeFocused()
  await expect(page.locator('.lv-facts')).toHaveText('Natt til i dag, fra 22:00Grense 10 min')
  await expect(page.getByText('Regnet ut 13:00')).toBeVisible()
  expect(await rows(page, 0)).toEqual([
    'I dag ikke ferdig | 8 t fra 05:00, pågår | 0,077 | ett bilde | 400 kB | 0,4 MB',
    '6. april | 20 t fra 01:30 | 0,13 | 10,5 t | 200 kB | 0,6 MB',
    '5. april startet 12:00 | 6 t fra 12:00 | 0,25 | 5,8 t | 200 kB | 0,6 MB',
    ...[4, 3, 2, 1].map((day) => `${day}. april | Før første bilde`),
  ])
  expect(await rows(page, 1)).toEqual(['I dag | 7 t fra 22:00', '6. april | 4 t 30 min fra 01:30'])
  const gaps = await page.locator('.lv-day p').evaluateAll((all) => all.map((gap) => getComputedStyle(gap).color))
  expect(gaps.map((colour) => colour === amber), 'only the gap going on').toEqual([true, ...Array(8).fill(false)])
  await expect(page.locator('.lv-num')).not.toHaveCSS('color', amber)
  await expectGoodPage(page)

  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
})

test('a silent camera: days without pictures say so, gaps stand whole over midnight, and from 22 the new night counts', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-03-20T12:00+01:00', 100], ['2027-04-02T10:00:00+02:00', 1500], ['2027-04-02T10:00:15+02:00', 1500],
    ['2027-04-05T23:40+02:00', 100], ['2027-04-06T00:17+02:00', 100], ['2027-04-06T16:59+02:00', 100],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T23:10+02:00')

  await page.goto(`${barn.url}tall`)
  await expect(page.locator('.lv-num')).toHaveText('8 t største hull om natta')
  await expect(page.getByText('Natt til i dag, hele natta')).toBeVisible()
  expect(await rows(page, 0)).toEqual([
    'I dag ikke ferdig | Ingen bilder siden 6. april 16:59',
    '6. april | 30 t 11 min fra 16:59, pågår | 0,083 | 16,7 t | 100 kB | 0,2 MB',
    '5. april | 85 t 39 min fra 2. april 10:00 | 0,042 | ett bilde | 100 kB | 0,1 MB',
    '4. april | Ingen bilder',
    '3. april | Ingen bilder',
    '2. april | 309 t fra 20. mars 12:00 | 0,083 | 15,0 sek | 1,5 MB | 3 MB',
    '1. april | Ingen bilder',
  ])
  expect(await rows(page, 1)).toEqual([
    'I morgen ikke ferdig | 1 t 10 min fra 22:00, pågår',
    'I dag | 8 t hele natta',
    '6. april | 5 t 43 min fra 00:17',
    ...[5, 4, 3, 2].map((day) => `${day}. april | 8 t hele natta`),
  ])
  await expect(page.getByText('Ingen bilder siden')).toHaveCSS('color', amber)
  await expectGoodPage(page)
})

test('in the home-screen app the page’s own ground stays behind the status bar, and the headings stick below it', async ({ page, barn }) => {
  for (const day of [1, 2, 3, 4, 5, 6, 7]) barn.uploadAt(`2027-04-0${day}T12:00+02:00`, 100)
  barn.setClock('2027-04-07T13:00+02:00')
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59 } })
  await page.goto(`${barn.url}tall`)
  const heads = page.locator('.lv-heads').first()
  await expect(heads).toBeVisible()
  await heads.evaluate((row) => scrollBy(0, row.getBoundingClientRect().top + 100))
  expect((await heads.boundingBox())!.y).toBe(59)
  const { data } = await phone.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: await page.evaluate(() => scrollY), width: 390, height: 59, scale: 1 } })
  const colours = await page.evaluate(async (png) => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${png}` })
    await image.decode()
    const pen = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d')!
    pen.drawImage(image, 0, 0)
    const { data } = pen.getImageData(0, 0, image.naturalWidth, image.naturalHeight)
    return [...new Set(Array.from({ length: data.length / 4 }, (_, i) => data.slice(i * 4, i * 4 + 3).join()))]
  }, data)
  expect(colours, 'only bg behind the clock').toEqual(['17,20,18'])
})

test('before there are numbers the page says why, and it asks again when it is taken up', async ({ page, barn }) => {
  test.setTimeout(60_000)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', (route) => held.then(() => route.continue()))
  await page.goto(`${barn.url}tall`)
  await expect(page.getByRole('status')).toHaveText('Henter tallene')
  await expectGoodPage(page)
  letThrough()
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()

  barn.uploadAt('2027-04-07T02:00+02:00', 100)
  barn.setClock('2027-04-07T02:30+02:00')
  await takeUp(page)
  await expect(page.locator('.lv-num')).toHaveText('30 min største hull om natta')
  await expect(page.locator('.lv-num')).toHaveCSS('color', amber)
  await expect(page.locator('.lv-facts')).toContainText('Natt til i dag (startet 02:00), fra 02:00, pågår')
  expect((await rows(page, 0)).slice(0, 2)).toEqual(['I dag ikke ferdig startet 02:00 | 30 min fra 02:00, pågår | for tidlig | ett bilde | 100 kB | 0,1 MB', '6. april | Før første bilde'])
  expect(await rows(page, 1)).toEqual(['I dag ikke ferdig startet 02:00 | 30 min fra 02:00, pågår'])

  barn.silence()
  await takeUp(page)
  await expect(page.getByRole('status')).toHaveText('Får ikke kontakt med Lammevakt', { timeout: 12_000 })
  await expect(page.locator('.lv-num, .lv-list'), 'old numbers never stand as new').toHaveCount(0)
  await expectGoodPage(page)
  barn.wake()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(page.locator('.lv-num')).toBeVisible()
  await expect(page.locator('h1')).toBeFocused()
})

test('a tap on the link when the phone has lost its line still opens the page, which says so', async ({ page, barn }) => {
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Venter på det første bildet' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.context().setOffline(true)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(page.getByRole('status')).toHaveText('Får ikke kontakt med Lammevakt')
})

test('one question when it is opened, taken up and for each tap, one at a time, in one status, on a page with its own name', async ({ page, barn }) => {
  const asked: Route[] = [] // and none is answered
  const givenUp: string[] = []
  page.on('requestfailed', (question) => givenUp.push(question.url()))
  await page.route('**/_serverFn/**', (route) => void asked.push(route))
  await page.goto(`${barn.url}tall`)
  await expect(page).toHaveTitle('Tall for 7 dager')
  await expect.poll(() => asked.length).toBe(1)
  for (const times of [2, 3]) {
    await takeUp(page)
    await expect.poll(() => asked.length).toBe(times)
  }
  await expect.poll(() => givenUp.filter((url) => url.includes('/_serverFn/')).length, 'only the last question still waits').toBe(2)
  expect(asked, 'none when it is put away').toHaveLength(3)
  const status = await page.getByRole('status').elementHandle()
  await asked[2].abort()
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible()
  expect(await status!.textContent(), 'the same element, so a screen reader hears it').toBe('Får ikke kontakt med Lammevakt')

  await takeUp(page)
  await expect(page.getByRole('status'), 'what it said before the phone slept is no longer known').toHaveText('Henter tallene', { timeout: 1_000 })
  const retry = page.getByRole('button')
  await expect(retry).toHaveCount(0)
  await expect.poll(() => asked.length).toBe(4)
  await asked[3].abort()
  await retry.tap()
  await expect(retry).toHaveText('Prøver')
  await expect.poll(() => asked.length).toBe(5)
  await asked[4].abort()
  await expect(retry).toHaveText('Prøv igjen')
  expect(asked, 'one for the tap').toHaveLength(5)
})

test('the clocks go forward: that night is 7 hours and that day 23', async ({ page, barn }) => {
  for (const time of ['2027-03-27T21:00+01:00', '2027-03-28T08:00+02:00', '2027-03-28T20:00+02:00', '2027-03-29T01:00+02:00']) barn.uploadAt(time, 100)
  barn.setClock('2027-03-29T07:00+02:00')

  await page.goto(`${barn.url}tall`)
  await expect(page.locator('.lv-num')).toHaveText('7 t største hull om natta')
  expect((await rows(page, 0)).slice(0, 3)).toEqual([
    'I dag ikke ferdig | 6 t fra 01:00, pågår | 0,14 | ett bilde | 100 kB | 0,1 MB',
    '28. mars | 12 t fra 08:00 | 0,087 | 12,0 t | 100 kB | 0,2 MB', // 2 pictures in 23 hours; in 24 it would be 0,083
    '27. mars startet 21:00 | 10 t fra 21:00 | 0,33 | ett bilde | 100 kB | 0,1 MB',
  ])
  expect(await rows(page, 1)).toEqual(['I dag | 5 t fra 01:00', '28. mars | 7 t hele natta'])
})
