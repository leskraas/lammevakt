import { AxeBuilder } from '@axe-core/playwright'
import { type Browser, expect, type Page, type Route } from '@playwright/test'
import { loseAnswer, openFarm, test } from './serve'

// «Ferdige», a finished lambing's page, and «Angre «Ferdig»» there.

const calls = '**/_serverFn/**'
const TIME = '\\d\\d:\\d\\d'
const says = (text: string) => new RegExp(`^${text.replaceAll('TIME', TIME).replaceAll('DATE', '\\d+\\. [a-z]+')}$`)
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name, exact: true })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const rows = (page: Page) => page.locator('.lv-list').getByRole('listitem')
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: new RegExp(`^${name}`) })
const settle = (page: Page) => page.waitForTimeout(700) // taps wait 600 ms after the list changes
const gone = (route: Route) => route.abort()

async function tap(page: Page, name: string | RegExp) {
  await expect(button(page, name)).toBeVisible()
  await settle(page)
  await button(page, name).tap()
  await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
}

async function open(page: Page, name: string | RegExp, title: string) {
  await expect(link(page, name)).toBeVisible()
  await settle(page)
  await link(page, name).tap()
  await expect(heading(page)).toHaveText(title)
}

async function openOther(browser: Browser, url: string) {
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await openFarm(other, url)
  return other
}

const seriousIn = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')

// B is started before A and finished after it.
const SEED = 'I gang:50,A:1700:1650:1640/1600,B:1723:1608:1586:1564/1540,C:1500/1470'

test('«Ferdige» has the finished lambings, newest first, and each opens with every step, without a request', async ({ page, serve }) => {
  const { url } = await serve(4178, { SEED })
  await openFarm(page, url)
  await expect(heading(page)).toHaveText('1 fødsel i gang')
  await page.route('**/*', gone) // the server is stopped, also for scripts
  await tap(page, 'Vannblære, I gang')
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))

  await open(page, 'Ferdige', 'Ferdige')
  await expect(page).toHaveURL(`${url}ferdige`)
  await expect(heading(page)).toBeFocused()
  await expect(rows(page)).toHaveText([says('C DATE, TIME–TIME ?'), says('B DATE, TIME–TIME 2 lam'), says('A DATE, TIME–TIME 1 lam')])
  for (const one of await rows(page).all()) expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(72)
  expect(await seriousIn(page)).toEqual([])

  await open(page, /^B /, 'B')
  await expect(heading(page)).toBeFocused()
  await expect(page.locator('.lv-num')).toHaveText('2 lam på 3 t 3 min')
  await expect(page.locator('.lv-facts')).toHaveText(says('DATE'))
  await expect(rows(page)).toHaveText(['Fødsel i gang', 'Vannblære', 'Lam født, lam 1', 'Lam født, lam 2', 'Ferdig'].map((step) => says(`TIME ${step}`)))
  await expect(page.getByRole('button'), 'no time can be changed').toHaveText([says('Angre «Ferdig» TIME')])
  await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør|Endre/i)
  expect(await seriousIn(page)).toEqual([])

  await link(page, 'Ferdige').tap()
  await expect(row(page, 'B')).toBeFocused()
  await open(page, /^C /, 'C')
  await expect(page.locator('.lv-num'), 'no lamb was logged').toHaveText('30 min fra start til ferdig')
  await page.goBack()
  await expect(row(page, 'C')).toBeFocused()
  await link(page, 'I gang').tap()
  await expect(heading(page)).toHaveText('1 fødsel i gang')
  await expect(heading(page)).toBeFocused()
  await expect(page).toHaveURL(url)
  await expect(row(page, 'I gang'), 'the unsaved tap is kept').toContainText('er ikke lagret')
  expect(asked).toEqual([])
})

test('«Ferdige» is there with nothing finished, and the «ferdig» line opens the lambing', async ({ page, serve }) => {
  const { url } = await serve(4179, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  await open(page, 'Ferdige', 'Ferdige')
  await expect(page.locator('main')).toHaveText('I gangFerdigeIngen ferdige fødsler ennå.')
  await link(page, 'I gang').tap()

  await tap(page, 'Ferdig, A')
  await open(page, says('A ferdig TIME'), 'A')
  await expect(rows(page)).toHaveText([says('TIME Fødsel i gang'), says('TIME Ferdig')])
  await page.goBack()
  await expect(row(page, 'A'), 'the phone’s back leads to the line').toBeFocused()
  await open(page, says('A ferdig TIME'), 'A')
  await link(page, 'Ferdige').tap()
  await expect(heading(page)).toHaveText('Ferdige')
  await expect(row(page, 'A')).toBeFocused()
  await settle(page)
  await link(page, 'I gang').tap()
  await expect(page).toHaveURL(url)
  await expect(row(page, 'A')).toHaveText(says('A ferdig TIME'))
})

test('«Angre «Ferdig»» on an old lambing puts it back with its clock, on both phones', async ({ page, browser, serve }) => {
  const { url } = await serve(4180, { SEED })
  await openFarm(page, `${url}ferdige`)
  await open(page, /^C /, 'C')
  await page.reload()
  await tap(page, says('Angre «Ferdig» TIME'))
  await expect(page.locator('.lv-facts')).toContainText('Pressveer i 25 t')
  await expect(rows(page)).toHaveCount(1)
  await expect(page.locator(':focus')).toHaveCount(1)
  await link(page, 'I gang').tap()
  await expect(page).toHaveURL(url)
  await expect(row(page, 'C')).toBeFocused()
  await open(page, 'Ferdige', 'Ferdige')
  await expect(rows(page)).toHaveCount(2)
  const other = await openOther(browser, url)
  await expect(heading(other)).toHaveText('2 fødsler i gang')
  await expect(row(other, 'C')).toContainText('Pressveer i 25 t')
})

test('an undo of «Ferdig» that fails says so on the page, and one the other phone already made counts as done', async ({ page, browser, serve }) => {
  const { url } = await serve(4181, { SEED })
  await openFarm(page, `${url}ferdige`)
  await open(page, /^B /, 'B')
  const frame = page.locator('.undo')
  await page.route(calls, gone)
  await tap(page, says('Angre «Ferdig» TIME'))
  await expect(frame).toHaveText(says('«Ferdig» TIME er ikke angret.Prøv igjen'))
  await expect(page.locator('.lv-num')).toHaveText('2 lam på 3 t 3 min')
  await page.unroute(calls, gone)

  const other = await openOther(browser, `${url}ferdige`)
  await open(other, /^B /, 'B')
  await tap(other, says('Angre «Ferdig» TIME'))
  await link(other, 'I gang').tap()
  await tap(other, /^Lam født, .*B$/)
  await tap(page, 'Prøv igjen')
  await expect(page.locator('.lv-facts'), 'it goes on, as the other phone left it').toContainText('0 min siden siste lam')
  await expect(heading(page)).toHaveText('B')
})

test('without the code no answer has a finished lambing', async ({ page, playwright, serve }) => {
  const { url } = await serve(4182, { SEED: 'Hemmelig:300/200' })
  const listed = page.waitForRequest((request) => request.url().includes('/_serverFn/') && request.method() === 'GET')
  await openFarm(page, `${url}ferdige`)
  await expect(rows(page)).toHaveCount(1)
  const request = await listed
  const { cookie, ...headers } = await request.allHeaders()
  const phone = await playwright.request.newContext()
  const ask = async (address: string, more = {}) => (await phone.get(address, { headers: { ...headers, ...more } })).text()
  expect(await ask(request.url(), { cookie }), 'the same request with the code').toContain('Hemmelig')
  for (const address of [request.url(), url, `${url}ferdige`, `${url}fodsel/1`]) expect(await ask(address)).not.toContain('Hemmelig')
})

test('the header and «Ferdige» keep inside the phone, also with the text at 200 %', async ({ page, serve }) => {
  await openFarm(page, (await serve(4183, { SEED: 'Søye 2417 i bingen innerst til venstre:4000:3990:3980/1000' })).url)
  for (const width of [195, 300, 320, 390]) { // 195 px is a 390 px phone with the text at 200 %
    await page.setViewportSize({ width, height: 422 })
    const spills = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter((it) => it.getBoundingClientRect().right > innerWidth).map((it) => it.textContent))
    expect(await spills(), `the list at ${width} px`).toEqual([])
    await open(page, 'Ferdige', 'Ferdige')
    expect(await spills(), `«Ferdige» at ${width} px`).toEqual([])
    await link(page, 'I gang').tap()
    await expect(heading(page)).toHaveText('Ingen fødsler i gang')
  }
})

/** As when the farmer opens the app again: it asks for the list. */
async function showAgain(page: Page) {
  const answered = page.waitForResponse((response) => response.url().includes('/_serverFn/') && response.request().method() === 'GET')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await (await answered).finished()
}

/** The list gets through, but nothing that is sent. */
const onlyList = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())

test('a step that was saved before the other phone tapped «Ferdig» is not called unsaved, though only the list gets through', async ({ page, browser, serve }) => {
  const { url } = await serve(4184, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  await expect(heading(page)).toHaveText('2 fødsler i gang')
  await page.route(calls, loseAnswer)
  await tap(page, 'Vannblære, A')
  await expect(row(page, 'A')).toContainText('er ikke lagret')
  const other = await openOther(browser, url)
  await tap(other, 'Ferdig, A')
  await button(page, 'Forkast, A').focus()
  await page.unroute(calls, loseAnswer)
  await page.route(calls, onlyList)
  await showAgain(page)
  await expect(row(page, 'A')).toHaveText(says('A ferdig TIME'))
  await expect(row(page, 'A'), 'its button is gone, and the line has the focus').toBeFocused()
  await open(page, says('A ferdig TIME'), 'A')
  await expect(rows(page)).toHaveText([says('TIME Fødsel i gang'), says('TIME Vannblære'), says('TIME Ferdig')])
  await expect(page.locator('main')).not.toContainText('er ikke lagret')
})

test('nor is one whose answer is still on its way, or whose every answer was lost until the list came', async ({ page, browser, serve }) => {
  const { url } = await serve(4185, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  await expect(heading(page)).toHaveText('2 fødsler i gang')
  let lose = () => {}
  const held = new Promise<void>((resolve) => (lose = resolve))
  let saved = 0
  await page.route(calls, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await route.fetch()
    saved++
    await held
    await route.abort()
  })
  await settle(page)
  await button(page, 'Vannblære, A').tap()
  await expect.poll(() => saved).toBe(1)
  const other = await openOther(browser, url)
  await tap(other, 'Ferdig, A')
  await showAgain(page)
  await expect(row(page, 'A')).toHaveText(says('A ferdig TIME'))
  lose()
  await expect.poll(() => saved, 'it is sent once more').toBe(2)
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  await expect(row(page, 'A')).toHaveText(says('A ferdig TIME'))
})

test('a «Ferdig» that was undone is not called «ikke angret» when the other phone has tapped a new one', async ({ page, browser, serve }) => {
  const { url } = await serve(4186, { SEED })
  await openFarm(page, `${url}ferdige`)
  await open(page, /^C /, 'C')
  await page.route(calls, loseAnswer)
  await page.route(calls, (route) => (route.request().method() === 'GET' ? route.abort() : route.fallback()))
  await tap(page, says('Angre «Ferdig» TIME'))
  await expect(page.locator('.undo')).toHaveText(says('«Ferdig» TIME er ikke angret.Prøv igjen'))
  const other = await openOther(browser, url)
  await tap(other, 'Ferdig, C')
  await page.unroute(calls)
  await showAgain(page)
  await expect(page.locator('.lv-num'), 'it took longer now').toHaveText('25 t fra start til ferdig')
  await expect(page.locator('.undo')).toHaveText(says('Angre «Ferdig» TIME'))
})

test('a double tap on a back link goes back once', async ({ page, serve }) => {
  const { url } = await serve(4187, { SEED })
  await openFarm(page, url)
  await open(page, 'Ferdige', 'Ferdige')
  await open(page, /^B /, 'B')
  await settle(page)
  const { x, y, width, height } = (await link(page, 'Ferdige').boundingBox())!
  await page.touchscreen.tap(x + width / 2, y + height / 2)
  await expect(heading(page)).toHaveText('Ferdige')
  await page.touchscreen.tap(x + width / 2, y + height / 2)
  await settle(page)
  await expect(page).toHaveURL(`${url}ferdige`)
  await link(page, 'I gang').tap()
  await expect(page).toHaveURL(url)
})

test('a lambing that ended two days later has both dates, and a time keeps to its own line', async ({ page, serve }) => {
  await openFarm(page, `${(await serve(4188, { SEED: 'A:4000:3990:3980/1000,B:200:190:180/100' })).url}ferdige`)
  await expect(rows(page)).toHaveText([says('B DATE, TIME–TIME 1 lam'), says('A DATE, TIME–DATE TIME 1 lam')])
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const parts = await page.locator('.lv-list .whole').evaluateAll((all) => all.map((it) => [it.textContent, it.getClientRects().length, it.getBoundingClientRect().height < 30]))
    expect(parts, 'each date, time and number of lambs').toHaveLength(7)
    for (const [text, boxes, oneLine] of parts) expect([text, boxes, oneLine], `at ${width} px`).toEqual([text, 1, true])
  }
  await open(page, /^A /, 'A')
  await expect(page.locator('.lv-facts')).toHaveText(says('DATE–DATE'))
})

test('a lambing opens from «Ferdige» without the list in between', async ({ page, serve }) => {
  await openFarm(page, `${(await serve(4189, { SEED })).url}ferdige`)
  await expect(rows(page)).toHaveCount(3)
  await page.evaluate(() => {
    const shown: string[] = []
    Object.assign(window, { shown })
    new MutationObserver(() => {
      const text = document.querySelector('h1')?.textContent
      if (text && text !== shown.at(-1)) shown.push(text)
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await open(page, /^B /, 'B')
  await link(page, 'Ferdige').tap()
  await expect(row(page, 'B')).toBeFocused()
  expect(await page.evaluate(() => (window as unknown as { shown: string[] }).shown)).toEqual(['B', 'Ferdige'])
})

test('a row does not fade with reduced motion, and shows the focus only to the keyboard', async ({ page, serve }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openFarm(page, `${(await serve(4190, { SEED })).url}ferdige`)
  await expect(link(page, /^B /)).toHaveCSS('transition-duration', '0s')
  for (const back of [() => link(page, 'Ferdige').tap(), () => page.goBack()]) {
    await open(page, /^B /, 'B')
    await back()
    await expect(row(page, 'B')).toBeFocused()
    await expect(row(page, 'B'), 'after a tap').toHaveCSS('outline-style', 'none')
  }
  await settle(page)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('B')
  await settle(page)
  await link(page, 'Ferdige').focus()
  await page.keyboard.press('Enter')
  await expect(row(page, 'B')).toBeFocused()
  await expect(row(page, 'B'), 'with the keyboard').toHaveCSS('outline-style', 'solid')
})
