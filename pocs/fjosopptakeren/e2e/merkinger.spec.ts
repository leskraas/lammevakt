import { expect, type Page } from '@playwright/test'
import { asksFor, expectGoodPage, takeUp, test, type Barn } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

type Made = ['lamb' | 'helped', string]

/** Makes these marks with the page's own way of saving one: a tap is held back, and sent once for each with its kind and time. */
async function mark(page: Page, barn: Barn, marks: Made[]) {
  await page.goto(barn.url)
  const tapped = page.waitForRequest((request) => request.method() === 'POST')
  await page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  const tap = await tapped
  await page.unroute('**/_serverFn/**')
  const bodies = marks.map(([kind, time]) => tap.postData()!.replace('"lamb"', `"${kind}"`).replace(/\d{13}/, String(Date.parse(time))))
  const headers = Object.fromEntries(Object.entries(tap.headers()).filter(([name]) => /^(accept|content-type|x-)/.test(name)))
  const answers = await page.evaluate(([url, headers, bodies]) =>
    Promise.all(bodies.map(async (body) => (await fetch(url, { method: 'POST', headers, body })).status)), [tap.url(), headers, bodies] as const)
  expect(answers).toEqual(marks.map(() => 200))
}

/** The database in memory takes 2 seconds to start, and over 5 on a busy machine. Before a test that holds the page to its 5 seconds. */
async function startDatabase(page: Page, barn: Barn) {
  await expect(async () => {
    await page.goto(`${barn.url}merkinger`)
    await expect(page.getByText('Trykk «Lam født nå» på Fjøset, så kommer merket her.')).toBeVisible({ timeout: 6_000 })
  }).toPass({ timeout: 30_000 })
}

/** 60 marks, 97 minutes apart, two lambs for each time the farmer had to help. */
const sixty = Array.from({ length: 60 }, (_, i): Made => [i % 3 ? 'lamb' : 'helped', new Date(Date.parse('2027-04-07T01:03Z') - i * 97 * 60_000).toISOString()])

/** Each date with its rows, as they read. */
const list = (page: Page) => page.locator('.lv-body h2').evaluateAll((dates) =>
  dates.map((date) => [date, ...date.nextElementSibling!.querySelectorAll('li')].map((part) => [...(part.querySelector('span') ?? part).childNodes].map((words) => words.textContent).join(', ').replace(/\s/g, ' '))))
const rows = (page: Page) => page.getByRole('listitem')
/** What was tapped, and what became of it. */
const strip = (page: Page) => page.locator('div.lv-slip')
const toMarks = async (page: Page) => {
  await page.getByRole('link', { name: 'Natta' }).tap()
  await page.getByRole('link', { name: 'Merkinger' }).tap()
}

test('from «Fjøset» to every mark, newest moment first, under its date in Norway', async ({ page, barn }) => {
  await mark(page, barn, [ // not in order: a mark can be about an earlier moment than the one made before it
    ['lamb', '2027-04-06T14:10+02:00'], ['helped', '2027-04-07T02:21+02:00'], ['lamb', '2027-04-07T02:24+02:00'], ['lamb', '2027-04-06T23:58+02:00'],
    ['lamb', '2027-04-05T21:12+02:00'], ['lamb', '2026-04-05T21:12+02:00'], ['helped', '2027-04-06T13:52+02:00'], ['lamb', '2027-04-06T13:48+02:00'],
  ])
  await toMarks(page)
  await expect(rows(page)).toHaveCount(8)
  await expect(page.getByRole('main').getByRole('status'), 'a screen reader hears that the list has come').toHaveText('Merkingene er hentet')
  await expect(page).toHaveTitle('Merkinger, Lammevakt')
  await expect(page.getByRole('heading', { name: 'Merkinger' })).toBeFocused()
  expect(await list(page), 'each with who made it').toEqual([
    ['7. april', 'Lam født 02:24, Ola', 'Måtte hjelpe 02:21, Ola'],
    ['6. april', 'Lam født 23:58, Ola', 'Lam født 14:10, Ola', 'Måtte hjelpe 13:52, Ola', 'Lam født 13:48, Ola'],
    ['5. april', 'Lam født 21:12, Ola'],
    ['5. april', 'Lam født 21:12, Ola'], // the year before
  ])
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!
  const [title, date, surface, row] = [await box('h1'), await box('.lv-body h2'), await box('.lv-body ol'), await box('li')]
  expect(date.y).toBeGreaterThan(title.y + title.height)
  expect(surface.y).toBeGreaterThan(date.y + date.height)
  expect(surface).toMatchObject({ x: 16, width: 358 })
  expect(row.height).toBeGreaterThanOrEqual(62)

  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
})

test('it says that it asks, that there are none, and after 5 seconds that no answer comes, and «Prøv igjen» brings the list', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await startDatabase(page, barn)
  const status = page.getByRole('main').getByRole('status')
  let answer = () => {}
  await page.route('**/_serverFn/**', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.continue()
  })
  await page.goto(`${barn.url}merkinger`)
  await expect(status).toHaveText('Henter merkingene')
  await expect.poll(() => (answer(), status.textContent())).toBe('Trykk «Lam født nå» på Fjøset, så kommer merket her.')
  await expectGoodPage(page)
  await page.unroute('**/_serverFn/**')

  await mark(page, barn, [['lamb', '2027-04-07T02:24+02:00']])
  await page.route('**/_serverFn/**', () => {}) // no answer
  const asked = page.waitForRequest('**/_serverFn/**')
  await page.goto(`${barn.url}merkinger`)
  await asked
  const from = Date.now()
  await expect(status).toHaveText('Henter merkingene')
  await expect(status).toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 8_000 })
  expect(Date.now() - from).toBeGreaterThan(4_500)
  const retry = page.getByRole('button', { name: 'Prøv igjen' })
  expect(await retry.boundingBox()).toMatchObject({ x: 16, width: 358, height: 58 })
  await expectGoodPage(page)
  await page.unroute('**/_serverFn/**')
  await retry.tap()
  await expect(rows(page)).toHaveText(['Lam født 02:24Ola'])
  await expect(retry).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Merkinger' })).toBeFocused()
})

test('a mark on its way is waited for, never called no marks, and one that takes over 5 seconds is no answer', async ({ page, barn }) => {
  test.setTimeout(60_000)
  await startDatabase(page, barn)
  const status = page.getByRole('main').getByRole('status')
  let store = () => {}
  await page.route('**/_serverFn/**', async (route) => {
    if (route.request().method() === 'POST') await new Promise<void>((resolve) => (store = resolve))
    await route.continue()
  })
  const markAndOpen = async (button: string) => {
    await page.getByRole('button', { name: button }).tap()
    await expect(strip(page)).toContainText('Lagrer')
    await toMarks(page)
    await expect(page.getByRole('heading', { name: 'Merkinger' })).toBeVisible()
  }
  await page.goto(barn.url)
  await markAndOpen('Lam født nå')
  await page.waitForTimeout(1_000) // time enough for a list without it
  await expect(status).toHaveText('Henter merkingene')
  store()
  await expect(rows(page)).toHaveText([/^Lam født \d\d:\d\dOla$/])

  await page.getByRole('link', { name: 'Fjøset' }).tap()
  await markAndOpen('Måtte hjelpe')
  await expect(status).toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 8_000 })
  store()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(rows(page)).toHaveCount(2)
})

for (const [end, left] of [['goes through', ['Måtte hjelpe']], ['is refused', ['Lam født', 'Måtte hjelpe']]] as const) {
  test(`a mark that is being taken back is never in the list as if it stays, and when «Angre» ${end} the list is what is stored`, async ({ page, barn }) => {
    test.setTimeout(60_000)
    await startDatabase(page, barn)
    const status = page.getByRole('main').getByRole('status')
    await page.goto(barn.url)
    for (const button of ['Måtte hjelpe', 'Lam født nå']) {
      await page.getByRole('button', { name: button }).tap()
      await expect(strip(page)).toHaveText(/Angre$/)
    }
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route('**/_serverFn/**', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await held
      await (end === 'goes through' ? route.continue() : route.abort())
    })
    await page.getByRole('button', { name: 'Angre' }).tap()
    await toMarks(page)
    await expect(page.getByRole('heading', { name: 'Merkinger' })).toBeVisible()
    await page.waitForTimeout(1_000) // time enough for a list with it
    await expect(status).toHaveText('Henter merkingene')
    if (end === 'goes through') { // it takes over 5 seconds, and «Prøv igjen» waits for it too
      await expect(status).toHaveText('Får ikke kontakt med Lammevakt.', { timeout: 8_000 })
      await page.getByRole('button', { name: 'Prøv igjen' }).tap()
      await page.waitForTimeout(1_000)
      await expect(rows(page)).toHaveCount(0)
    }
    answer()
    await expect(rows(page)).toHaveText(left.map((said) => new RegExp(`^${said} \\d\\d:\\d\\dOla$`)))
  })
}

test('the first mark comes where its place was, and nothing moves', async ({ page, barn }) => {
  await mark(page, barn, [['lamb', '2027-04-07T02:24+02:00']])
  let answer = () => {}
  await page.route('**/_serverFn/**', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.continue()
  })
  await page.goto(`${barn.url}merkinger`)
  const place = () => page.locator('.lv-row-waits, .lv-rows').evaluate((box) => {
    const { top, bottom } = box.getBoundingClientRect()
    return [Math.round(top), Math.round(bottom)]
  })
  const before = await place()
  await expect.poll(() => (answer(), rows(page).count())).toBe(1)
  expect(await place()).toEqual(before)
})

test('while it asks the page is good at every width', async ({ page, barn }) => {
  await page.addInitScript(() => { // the 5 seconds never pass
    const real = setTimeout
    Object.assign(window, { setTimeout: (act: () => void, ms?: number) => real(act, ms === 5_000 ? 1e6 : ms) })
  })
  await page.route('**/_serverFn/**', () => {})
  await page.goto(`${barn.url}merkinger`)
  await expectGoodPage(page)
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Henter merkingene')
})

test('with 60 marks it asks once, fetches no pictures, and is good at every width', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await mark(page, barn, sixty)
  await expect(page.getByText('Kameraet sender')).toBeVisible()
  await expectGoodPage(page) // «Fjøset»
  await page.goto('about:blank')
  const [asked, pictures] = [asksFor(page, '/_serverFn/'), asksFor(page, '/bilde/')]
  await page.goto(`${barn.url}merkinger`)
  await expect(rows(page)).toHaveCount(60)
  await takeUp(page)
  await expectGoodPage(page)
  expect(asked).toHaveLength(1)
  expect(pictures).toEqual([])
})

/** Answers as Neon's HTTP address does, and writes each question to the app's output. */
const NEON = (status: number, answer: object) => `
const real = fetch
globalThis.fetch = async (url, asked) => {
  if (!String(url).endsWith('/sql')) return real(url, asked)
  const what = JSON.parse(asked.body).query.split(' ')[0]
  console.log('ASKED ' + what)
  if (what === 'do') globalThis.isMade = true
  if (globalThis.isMade) return Response.json({ fields: [], rows: [], rowCount: 0, command: 'SELECT' })
  return Response.json(${JSON.stringify(answer)}, { status: ${status} })
}`
const fields = [['id', 23], ['camera', 25], ['kind', 25], ['at', 701], ['madeAt', 701]].map(([name, dataTypeID]) => ({ name, dataTypeID }))
const at = Date.parse('2027-04-07T02:24+02:00')
for (const [what, status, answer, says, asked] of [
  ['with a mark', 200, { fields, rows: [['1', 'cam-1', 'lamb', `${at}`, `${at}`]], rowCount: 1, command: 'SELECT' }, 'Lam født 02:24', ['select']],
  ['before its table is made', 400, { message: 'relation "mark" does not exist', code: '42P01' }, 'Trykk «Lam født nå» på Fjøset, så kommer merket her.', ['select', 'do', 'select']],
] as const) {
  test.describe(`a Neon database ${what}`, () => {
    test.use({ databaseUrl: 'postgres://bruker:hemmelig@base.example/marks', preload: NEON(status, answer) })
    test(`gets ${asked.length === 1 ? 'one question' : 'its tables, once,'} when the page is opened, also from a server that has just started`, async ({ page, barn }) => {
      await page.goto(`${barn.url}merkinger`)
      await expect(page.getByText(says)).toBeVisible()
      expect(barn.log().match(/ASKED \S+/g)).toEqual(asked.map((word) => `ASKED ${word}`))
    })
  })
}

test.describe('a Neon database that takes the question and says nothing', () => {
  const SILENT = `
const real = fetch
globalThis.fetch = (url, asked) => String(url).endsWith('/sql')
  ? new Promise((_, giveUp) => asked.signal.addEventListener('abort', () => giveUp(asked.signal.reason)))
  : real(url, asked)`
  test.use({ databaseUrl: 'postgres://bruker:hemmelig@base.example/marks', preload: SILENT })
  test('is given up by the server before the page gives up, so the log says why', async ({ page, barn }) => {
    await page.goto(`${barn.url}merkinger`)
    await expect(page.getByText('Får ikke kontakt med Lammevakt')).toBeVisible({ timeout: 8_000 })
    expect(barn.log()).toContain('The marks are not read: Error connecting to database')
    expect(barn.log()).not.toMatch(/hemmelig|base\.example/)
  })
})
