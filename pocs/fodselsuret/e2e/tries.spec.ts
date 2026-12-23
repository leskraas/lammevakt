import { expect } from '@playwright/test'
import { clockTime } from '../src/clock'
import { countTry } from '../src/tries.server'
import { CODE, openFarm, test } from './serve'

process.env.DATABASE_URL = 'memory' // for the count without a page
process.env.SEED = ''

test('ten wrong codes shut the door for everyone but the phones already in', async ({ page, browser, serve }) => {
  const { url, log } = await serve(4144)
  await openFarm(page, url)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ingen fødsler i gang')

  const stranger = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await stranger.goto(url)
  const field = stranger.getByLabel('Gårdskode')
  const button = stranger.getByRole('button', { name: 'Åpne' })
  const says = stranger.getByRole('status')
  const tried = stranger.waitForRequest((request) => request.method() === 'POST' && request.url().includes('/_serverFn/'))
  // In a phone's width, and in a small phone's with the text at 200 %.
  const places = async () => {
    const tops: number[] = []
    for (const width of [390, 180]) {
      await stranger.setViewportSize({ width, height: 844 })
      tops.push((await button.evaluate((it) => it.getBoundingClientRect())).top)
    }
    return tops
  }
  const before = await places()
  let sent = 0
  stranger.on('request', (request) => request.method() === 'POST' && sent++)
  await field.fill('   ')
  await button.click()
  await expect(field).toBeFocused()
  await stranger.waitForTimeout(200)
  expect(sent, 'only spaces is no try').toBe(0)
  await field.fill('feil-kode-00')
  await button.click()
  await expect(says).toHaveText('Feil kode. Prøv igjen.')
  expect(await places(), '«Åpne» stands still').toEqual(before)

  // The page's own request, sent many times at once: this is how a stranger tries them all.
  const request = await tried
  const { 'content-length': _, ...headers } = await request.allHeaders()
  const send = (code: string) => fetch(request.url(), { method: 'POST', headers, body: request.postData()!.replace('feil-kode-00', code) })
  const answers = await Promise.all(Array.from({ length: 20 }, async (_, i) => (await send(`feil-kode-${i + 10}`)).text()))
  expect(answers.filter((answer) => answer.includes('refused')), 'one of the ten was on the page').toHaveLength(20 - 8)
  expect(log().split('farm codes refused')).toHaveLength(2)

  await field.fill(CODE)
  await button.click()
  await expect(says).toHaveText(/^For mange forsøk\. Prøv igjen etter \d\d:\d\d\.$/)
  const until = answers.join().match(/\b\d{13}\b/)
  const shown = (await says.textContent())!.match(/\d\d:\d\d/)![0]
  expect(shown, 'never before the wait is over').toBe(clockTime(Math.ceil(Number(until) / 60_000) * 60_000))
  await expect(field).toHaveValue(CODE)
  await expect(field).toHaveAttribute('aria-invalid', 'false')
  expect(await places(), '«Åpne» stands still').toEqual(before)
  expect((await send(CODE)).headers.getSetCookie(), 'the right code gives no login').toEqual([])
  await stranger.reload()
  await expect(field).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ingen fødsler i gang')
})

test('the tenth wrong code within 10 minutes is refused, and so is all else for 10 minutes', async () => {
  const minute = 60_000
  const start = Date.parse('2027-04-07T01:00:00Z')
  const at = (minutes: number, right = false) => countTry(right, start + minutes * minute)
  const wrong = { state: 'wrong' }

  expect(await at(0)).toEqual(wrong)
  for (let i = 0; i < 8; i++) expect(await at(9)).toEqual(wrong)
  expect(await at(9, true), 'the right code gets in, and is not counted').toEqual({ state: 'in' })
  expect(await at(10), 'the first one is 10 minutes old').toEqual(wrong)
  const refused = { state: 'refused', until: start + 21 * minute }
  expect(await at(11), 'the tenth').toEqual(refused)
  expect(await at(20)).toEqual(refused)
  expect(await at(20.9, true), 'the right one too').toEqual(refused)
  expect(await at(21, true)).toEqual({ state: 'in' })
  for (let i = 0; i < 9; i++) expect(await at(21), 'the count starts again').toEqual(wrong)
  expect(await at(21)).toEqual({ state: 'refused', until: start + 31 * minute })
})
