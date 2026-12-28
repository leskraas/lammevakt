import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, takeUp, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const amber = 'rgb(255, 180, 61)'
/** The table's rows as they read: the day, the pictures and the longest gap. */
const rows = (page: Page) => page.locator('.lv-week tbody tr').evaluateAll((all) =>
  all.map((row) => [...row.children].map((cell) => [...cell.childNodes].filter((part) => !(part as Element).ariaHidden).map((part) => part.textContent).join('').replace(/\s/g, ' ')).join(' | ')))
const table = (page: Page) => page.getByRole('table')
const ready = (page: Page) => expect(page.getByRole('status')).toHaveText('Et hull er tida mellom to bilder.')

// Every expected number here is worked out by hand from the pictures, never by the app's own code.
test('the known set: from «Fjøset» to the numbers, and each one is what the uploaded pictures give by hand', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-04-05T12:00+02:00', 300], ['2027-04-05T18:00+02:00', 100], ['2027-04-05T23:30+02:00', 200],
    ['2027-04-06T00:30+02:00', 100], ['2027-04-06T01:30+02:00', 300], ['2027-04-06T21:30+02:00', 200], ['2027-04-07T05:00+02:00', 400],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T13:00+02:00')

  await page.goto(barn.url)
  await page.getByRole('link', { name: 'Natta' }).tap()
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await ready(page)
  await expect(page.locator('h1')).toBeFocused()
  await expect(table(page).getByRole('columnheader')).toHaveText(['Dag', 'Bilder', 'Største hull'])
  expect(await rows(page)).toEqual([
    'I dag | 1 | 8 t, 05:00–nå',
    '6. april | 3 | 20 t, 01:30',
    '5. april | 3 | 6 t, 12:00',
    ...[4, 3, 2, 1].map((day) => `${day}. april | Før første bilde`),
  ])
  const gaps = await page.locator('.lv-week td:last-child').evaluateAll((all) => all.map((gap) => getComputedStyle(gap).color))
  expect(gaps.map((colour) => colour === amber), 'only the gap going on').toEqual([true, ...Array(6).fill(false)])
  await expectGoodPage(page)

  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
})

test('a silent camera: days without pictures say so, gaps stand whole over midnight, and one that goes on is amber', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-03-20T12:00+01:00', 100], ['2027-04-02T10:00:00+02:00', 1500], ['2027-04-02T10:00:15+02:00', 1500],
    ['2027-04-05T23:40+02:00', 100], ['2027-04-06T00:17+02:00', 100], ['2027-04-06T16:59+02:00', 100],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T23:10+02:00')

  await page.goto(`${barn.url}tall`)
  await ready(page)
  expect(await rows(page)).toEqual([
    'I dag | 0 | 30 t 11 min, 6. april 16:59–nå',
    '6. april | 2 | 30 t 11 min, 16:59–nå',
    '5. april | 1 | 85 t 39 min, 2. april 10:00',
    '4. april | 0 | 85 t 39 min, 2. april 10:00',
    '3. april | 0 | 85 t 39 min, 2. april 10:00',
    '2. april | 2 | 309 t, 20. mars 12:00',
    '1. april | 0 | 309 t, 20. mars 12:00',
  ])
  await expect(page.locator('.lv-week td:last-child').first()).toHaveCSS('color', amber)
  await expectGoodPage(page)
})

test('in the home-screen app the header stands below the status bar, and what scrolls ends under it', async ({ page, barn }) => {
  for (const day of [1, 2, 3, 4, 5, 6, 7]) barn.uploadAt(`2027-04-0${day}T12:00+02:00`, 100)
  barn.setClock('2027-04-07T13:00+02:00')
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59 } })
  await page.setViewportSize({ width: 390, height: 500 })
  await page.goto(`${barn.url}tall`)
  await ready(page)
  const main = page.getByRole('main')
  expect((await page.getByRole('link', { name: 'Natta' }).first().boundingBox())!.y).toBeGreaterThanOrEqual(59)
  expect(await main.evaluate((main) => (main.scrollBy(0, 100), main.scrollTop)), 'there is more than the screen holds').toBeGreaterThan(20)
  expect((await main.boundingBox())!.y, 'nothing scrolls up behind the clock').toBeGreaterThanOrEqual(59 + 48)
})

test('before there are numbers the page says why, and it asks again when it is taken up', async ({ page, barn }) => {
  test.setTimeout(60_000)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', (route) => held.then(() => route.continue()))
  await page.goto(`${barn.url}tall`)
  await expect(page.getByRole('status')).toHaveText('Henter tallene')
  await expect(page.locator('.lv-week tbody tr'), 'the room for the seven days').toHaveCount(7)
  await expectGoodPage(page)
  const box = await page.locator('.lv-glass').boundingBox()
  letThrough()
  await expect(page.getByRole('status')).toHaveText('Ingen bilder ennå. Kameraet er ikke koblet til.')
  await expect(page.getByRole('link', { name: 'Koble til kameraet' })).toHaveAttribute('href', '/kamera')

  barn.uploadAt('2027-04-07T02:00+02:00', 100)
  barn.setClock('2027-04-07T02:30+02:00')
  await takeUp(page)
  await ready(page)
  expect((await rows(page)).slice(0, 2)).toEqual(['I dag | 1 | 30 min, 02:00–nå', '6. april | Før første bilde'])
  await expect(page.locator('.lv-week td:last-child').first()).toHaveCSS('color', amber)
  expect(await page.locator('.lv-glass').boundingBox(), 'the numbers came in their own room').toEqual(box)

  barn.silence()
  await takeUp(page)
  await expect(page.getByRole('status')).toHaveText('Får ikke kontakt med Lammevakt', { timeout: 12_000 })
  await expect(table(page), 'old numbers never stand as new').toHaveCount(0)
  await expectGoodPage(page)
  barn.wake()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await ready(page)
  await expect(page.locator('h1')).toBeFocused()
})

test('a tap on the link when the phone has lost its line still opens the page, which says so', async ({ page, barn }) => {
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('status')).toHaveText('Ingen bilder ennå. Kameraet er ikke koblet til.')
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
  await expect(page).toHaveTitle('Tall for 7 dager, Lammevakt')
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

test('the clocks go forward: a gap over that night is counted in real hours', async ({ page, barn }) => {
  for (const time of ['2027-03-27T21:00+01:00', '2027-03-28T08:00+02:00', '2027-03-28T20:00+02:00', '2027-03-29T01:00+02:00']) barn.uploadAt(time, 100)
  barn.setClock('2027-03-29T07:00+02:00')

  await page.goto(`${barn.url}tall`)
  await ready(page)
  expect((await rows(page)).slice(0, 3)).toEqual([
    'I dag | 1 | 6 t, 01:00–nå',
    '28. mars | 2 | 12 t, 08:00',
    '27. mars | 1 | 10 t, 21:00', // 21:00 to 08:00 on the clock is 11
  ])
})

test('opened from «Kameraet» the way back is «Kameraet», and from «Natta» it is «Natta»', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  const back = page.getByRole('banner').getByRole('link')
  await page.goto(`${barn.url}kameraet`)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(page.getByRole('heading', { name: 'Tall for 7 dager' })).toBeVisible()
  await expect(back).toHaveText('Kameraet')
  await expect(page.locator('.lv-tabs [aria-current]')).toHaveText('Gården')
  await back.tap()
  await expect(page.getByRole('heading', { name: 'Kameraet', level: 1 })).toBeVisible()
  await page.goto(`${barn.url}natta`)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(back).toHaveText('Natta')
})
