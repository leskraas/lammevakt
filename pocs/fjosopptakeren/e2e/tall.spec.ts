import { expect, type Page, type Route } from '@playwright/test'
import { expectGoodPage, takeUp, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const amber = 'rgb(255, 180, 61)'
/** The seven days as they read: the day, its pictures and its largest gap. */
const rows = (page: Page) => page.locator('.lv-table tbody tr').evaluateAll((all) =>
  all.map((row) => [...row.children].map((part) => part.textContent!.replace(/\s/g, ' ')).join(' | ')))
const numbers = (page: Page) => page.getByText('Et hull er tida mellom to bilder.')
const heading = (page: Page) => page.getByRole('heading', { name: 'Tall for 7 dager' })
const silent = (page: Page) => page.getByText('Får ikke kontakt med Lammevakt.')

// Every expected number here is worked out by hand from the pictures, never by the app's own code.
test('the known set: from «Natta» to the numbers, and each one is what the uploaded pictures give by hand', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-04-05T12:00+02:00', 300], ['2027-04-05T18:00+02:00', 100], ['2027-04-05T23:30+02:00', 200],
    ['2027-04-06T00:30+02:00', 100], ['2027-04-06T01:30+02:00', 300], ['2027-04-06T21:30+02:00', 200], ['2027-04-07T05:00+02:00', 400],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T13:00+02:00')

  await page.goto(`${barn.url}natta`)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(numbers(page)).toBeVisible()
  await expect(heading(page)).toBeFocused()
  expect(await rows(page)).toEqual([
    'I dag | 1 | 8 t, 05:00', '6. april | 3 | 20 t, 01:30', '5. april | 3 | 6 t, 12:00',
    ...[4, 3, 2, 1].map((day) => `${day}. april | – | før første bilde`),
  ])
  const gaps = await page.locator('.lv-table tbody td:last-child').evaluateAll((all) => all.map((gap) => getComputedStyle(gap).color))
  expect(gaps.map((colour) => colour === amber), 'only the gap going on').toEqual([true, ...Array(6).fill(false)])
  await expectGoodPage(page)

  await page.getByRole('banner').getByRole('link', { name: 'Natta' }).tap()
  await expect(page.getByRole('heading', { name: 'Natta' })).toBeFocused()
})

test('a silent camera: days without pictures say so, and gaps stand whole over midnight, with the date they began', async ({ page, barn }) => {
  for (const [time, kB] of [
    ['2027-03-20T12:00+01:00', 100], ['2027-04-02T10:00:00+02:00', 1500], ['2027-04-02T10:00:15+02:00', 1500],
    ['2027-04-05T23:40+02:00', 100], ['2027-04-06T00:17+02:00', 100], ['2027-04-06T16:59+02:00', 100],
  ] as const) barn.uploadAt(time, kB)
  barn.setClock('2027-04-07T23:10+02:00')

  await page.goto(`${barn.url}tall`)
  await expect(numbers(page)).toBeVisible()
  expect(await rows(page)).toEqual([
    'I dag | 0 | 30 t 11 min, 6. april 16:59', '6. april | 2 | 30 t 11 min, 16:59', '5. april | 1 | 85 t 39 min, 2. april 10:00',
    '4. april | 0 | hele dagen', '3. april | 0 | hele dagen', '2. april | 2 | 309 t, 20. mars 12:00', '1. april | 0 | hele dagen',
  ])
  await expectGoodPage(page)
})

test('in the home-screen app the header stands below the status bar, also when the page is scrolled', async ({ page, barn }) => {
  for (const day of [1, 2, 3, 4, 5, 6, 7]) barn.uploadAt(`2027-04-0${day}T12:00+02:00`, 100)
  barn.setClock('2027-04-07T13:00+02:00')
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59 } })
  await page.setViewportSize({ width: 390, height: 500 })
  await page.goto(`${barn.url}tall`)
  await expect(numbers(page)).toBeVisible()
  await page.locator('.lv-main-part').evaluate((middle) => middle.scrollBy(0, 1e6))
  expect((await page.locator('.lv-head').boundingBox())!.y).toBe(59)
  expect((await page.locator('.lv-main-part').boundingBox())!.y, 'nothing is drawn behind the clock').toBeGreaterThanOrEqual(59)
})

test('before there are numbers the page says why, and it asks again when it is taken up', async ({ page, barn }) => {
  test.setTimeout(60_000)
  let letThrough = () => {}
  const held = new Promise<void>((resolve) => (letThrough = resolve))
  await page.route('**/_serverFn/**', (route) => held.then(() => route.continue()))
  await page.goto(`${barn.url}tall`)
  await expect(page.getByText('Henter tallene')).toBeVisible()
  await expect(page.locator('.lv-table tbody tr'), 'the days stand where they will').toHaveCount(7)
  await expectGoodPage(page)
  letThrough()
  await expect(page.getByText('Ingen bilder ennå. Kameraet har ikke sendt noe.')).toBeVisible()

  barn.uploadAt('2027-04-07T02:00+02:00', 100)
  barn.setClock('2027-04-07T02:30+02:00')
  await takeUp(page)
  await expect(numbers(page)).toBeVisible()
  expect((await rows(page)).slice(0, 2)).toEqual(['I dag | 1 | 30 min, 02:00', '6. april | – | før første bilde'])

  barn.silence()
  await takeUp(page)
  await expect(silent(page)).toBeVisible({ timeout: 12_000 })
  await expect(page.locator('.lv-table'), 'old numbers never stand as new').toHaveCount(0)
  await expectGoodPage(page)
  barn.wake()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(numbers(page)).toBeVisible()
  await expect(heading(page)).toBeFocused()
})

test('a tap on the link when the phone has lost its line still opens the page, which says so', async ({ page, barn }) => {
  await page.goto(`${barn.url}natta`)
  await expect(page.getByText('Ingen bilder ennå')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.context().setOffline(true)
  await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
  await expect(silent(page)).toBeVisible()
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
  const said = page.locator('main [role=status]')
  const status = await said.elementHandle()
  await asked[2].abort()
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible()
  expect(await status!.textContent(), 'the same element, so a screen reader hears it').toBe('Får ikke kontakt med Lammevakt.')

  await takeUp(page)
  await expect(said, 'what it said before the phone slept is no longer known').toHaveText('Henter tallene', { timeout: 1_000 })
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

test('the clocks go forward: the gap over that night is an hour shorter than the clock says', async ({ page, barn }) => {
  for (const time of ['2027-03-27T21:00+01:00', '2027-03-28T08:00+02:00', '2027-03-28T20:00+02:00', '2027-03-29T01:00+02:00']) barn.uploadAt(time, 100)
  barn.setClock('2027-03-29T07:00+02:00')

  await page.goto(`${barn.url}tall`)
  await expect(numbers(page)).toBeVisible()
  expect((await rows(page)).slice(0, 3)).toEqual(['I dag | 1 | 6 t, 01:00', '28. mars | 2 | 12 t, 08:00', '27. mars | 1 | 10 t, 21:00']) // from 21 in winter time to 08 in summer time
})
