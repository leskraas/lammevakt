import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, type Route } from '@playwright/test'
import { openFarm, settle, test } from './serve'

// One lambing's page: its steps, «Angre» there, and the way to it and back.

const TIME = '\\d\\d:\\d\\d'
const says = (text: string) => new RegExp(`^${text.replaceAll('TIME', TIME)}$`)
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const rows = (page: Page) => page.locator('.lv-list').getByRole('listitem')
const steps = (page: Page) => rows(page).locator('p:has(> b)') // a step's time and name
const top = async (page: Page, name: string) => (await row(page, name).boundingBox())!.y
const calls = '**/_serverFn/**'
const gone = (route: Route) => route.abort()

async function tap(page: Page, name: string | RegExp) {
  await expect(button(page, name)).toBeVisible()
  await settle(page)
  await button(page, name).tap()
  await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
}

async function openPage(page: Page, name: string) {
  await expect(link(page, `Endre, ${name}`)).toBeVisible()
  await settle(page)
  await link(page, `Endre, ${name}`).tap()
  await expect(heading(page)).toHaveText(name)
}

test('«Endre» opens the page with every step, and both ways back lead to the same lambing, without a request', async ({ page, serve }) => {
  const { url } = await serve(4176, { SEED: 'A:110,B:100,C:90,D:300:262:210:168:121:75,E:20' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['D', 'A', 'B', 'C', 'E'])
  const [waterBag, lamb] = [(await button(page, /^Vannblære, A/).boundingBox())!, (await button(page, /^Lam født, A/).boundingBox())!]
  expect(waterBag.width, 'equally wide beside «Endre»').toBe(lamb.width)

  await page.route('**/*', gone) // the server is stopped, also for scripts
  await tap(page, 'Vannblære, C')
  await expect(row(page, 'C')).toContainText('er ikke lagret')
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))

  await test.step('the page', async () => {
    await openPage(page, 'D')
    await expect(page).toHaveURL(/\/fodsel\/4$/)
    await expect(heading(page)).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.getByText('15 min over 1 time')).toBeVisible()
    await expect(page.getByText('1 t 15 min siden siste lam')).toBeVisible()
    await expect(steps(page)).toHaveText(['Fødsel i gang', 'Vannblære', 'Lam født, lam 1', 'Lam født, lam 2', 'Lam født, lam 3', 'Lam født, lam 4'].map((step) => says(`TIME ${step}`)))
    for (const step of await rows(page).all()) expect((await step.boundingBox())!.height).toBeGreaterThanOrEqual(60)
    await expect(button(page, says('Angre «Lam født» TIME'))).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør/i)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
    await link(page, 'I gang').tap()
    await expect(row(page, 'D')).toBeFocused()
  })

  await test.step('the list is where it was, and the unsaved tap is on both', async () => {
    await row(page, 'C').evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 100))
    for (const back of [() => link(page, 'I gang').tap(), () => page.goBack()]) {
      const before = await top(page, 'C')
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
      await openPage(page, 'C')
      await expect(page.locator('.lv-unsaved')).toContainText(says('«Vannblære» TIME er ikke lagret. Klokka går fortsatt fra TIME.Prøv igjenForkast'))
      await back()
      await expect(page).toHaveURL(url)
      await expect(row(page, 'C')).toBeFocused()
      expect(await top(page, 'C')).toBeCloseTo(before, 0)
      await expect(row(page, 'C')).toContainText('er ikke lagret')
    }
  })
  expect(asked).toEqual([])
})

test('after an undo on the page both ways back lead to the lambing where it stands now', async ({ page, serve }) => {
  await openFarm(page, (await serve(4172, { SEED: 'A:110,B:100,C:90,D:80,E:70,F:20:5,G:20:4' })).url)
  await expect(names(page)).toHaveText(['A', 'B', 'F', 'G', 'C', 'D', 'E'])
  for (const [name, back] of [['F', () => link(page, 'I gang').tap()], ['G', () => page.goBack()]] as const) {
    await openPage(page, name)
    await tap(page, says('Angre «Vannblære» TIME'))
    await expect(steps(page)).toHaveCount(1)
    await back()
    await expect(row(page, name)).toBeFocused()
    await settle(page) // the browser may scroll once more
    await expect(row(page, name)).toBeInViewport({ ratio: 1 })
  }
  await expect(names(page)).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
})

test('a step with a date keeps to the list, also with the text at 200 %', async ({ page, serve }) => {
  await openFarm(page, (await serve(4173, { SEED: `A:${25 * 60}::${24 * 60}` })).url)
  await openPage(page, 'A')
  for (const width of [195, 320, 390]) { // 195 px is a 390 px phone with the text at 200 %
    await page.setViewportSize({ width, height: 422 })
    const spills = await rows(page).evaluateAll((all) =>
      all.flatMap((li) => [...li.querySelectorAll('*')].filter((it) => it.getBoundingClientRect().right > li.parentElement!.getBoundingClientRect().right).map((it) => it.textContent)))
    expect(spills, `at ${width} px`).toEqual([])
  }
})

test('a reload keeps the page, and an address that is no lambing leads to the list', async ({ page, serve }) => {
  const { url } = await serve(4177, { SEED: 'A:50,B:40' })
  await openFarm(page, `${url}fodsel/2`)
  await expect(heading(page)).toHaveText('B')
  await page.reload()
  await expect(heading(page)).toHaveText('B')
  await expect(heading(page)).toBeFocused()
  await link(page, 'I gang').tap()
  await expect(row(page, 'B')).toBeFocused()
  await expect(page).toHaveURL(url)
  for (const address of ['fodsel/99', 'fodsel/x', 'fodsel']) {
    await page.goto(url + address)
    await expect(heading(page)).toHaveText('2 fødsler i gang')
    await expect(page).toHaveURL(url)
  }
})

test('the page opens and closes while a step waits for a server that hangs', async ({ page, serve }) => {
  await openFarm(page, (await serve(4168, { SEED: 'A:50,B:40' })).url)
  await expect(names(page)).toHaveText(['A', 'B'])
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(calls, async (route) => {
    await held
    await route.continue()
  })
  await settle(page)
  await button(page, 'Vannblære, A').tap()
  await openPage(page, 'B')
  await expect(button(page, says('Angre «Fødsel i gang» TIME'))).toBeDisabled()
  await link(page, 'I gang').tap()
  await expect(row(page, 'B')).toBeFocused()
  answer()
  await expect(row(page, 'A')).toContainText('0 min siden vannblære')
})

test('an undo on its way shows on its own lambing only', async ({ page, serve }) => {
  await openFarm(page, (await serve(4174, { SEED: 'A:80:20,B:50' })).url)
  await tap(page, 'Lam født, B')
  await openPage(page, 'A')
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(calls, async (route) => {
    await held
    await route.continue()
  })
  await settle(page)
  const undo = page.locator('.undo').getByRole('button')
  await undo.tap()
  await expect(undo).toHaveAttribute('aria-busy', 'true')
  await link(page, 'I gang').tap()
  const bar = button(page, 'Angre, B')
  await expect(bar).toBeDisabled()
  await expect(bar).toHaveAttribute('aria-busy', 'false')
  await openPage(page, 'B')
  await expect(undo).toBeDisabled()
  await expect(undo).toHaveAttribute('aria-busy', 'false')
  answer()
  await expect(undo).toBeEnabled()
})

test('a step not saved can be tried again or discarded on the page', async ({ page, serve }) => {
  await openFarm(page, (await serve(4175, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  const frame = page.locator('.lv-unsaved')
  await page.route(calls, gone)
  await tap(page, 'Vannblære, A')
  await openPage(page, 'A')
  await tap(page, 'Prøv igjen, A')
  await expect(frame).toContainText('er ikke lagret')
  await page.unroute(calls, gone)
  await tap(page, 'Prøv igjen, A')
  await expect(frame).toHaveCount(0)
  await expect(steps(page)).toHaveCount(2)
  await expect(heading(page)).toBeFocused()
  await link(page, 'I gang').tap()

  await page.route(calls, gone)
  await tap(page, /^Lam født, A/)
  await openPage(page, 'A')
  await tap(page, 'Forkast, A')
  await expect(frame).toHaveCount(0)
  await expect(steps(page)).toHaveCount(2)
  await expect(heading(page)).toBeFocused()
})

test('the page takes back step after step, also after a reload, and the start leads to the list', async ({ page, serve }) => {
  const { url } = await serve(4169, { SEED: 'A:80:50,B:40' })
  await openFarm(page, url)
  await tap(page, 'Lam født, A')
  await page.reload()
  await expect(page.locator('.lv-undo')).toHaveCount(0)
  await openPage(page, 'A')
  await page.reload()
  await tap(page, says('Angre «Lam født» TIME'))
  await expect(page.getByText('50 min siden vannblære')).toBeVisible()
  await expect(steps(page)).toHaveText([says('TIME Fødsel i gang'), says('TIME Vannblære')])
  await tap(page, says('Angre «Vannblære» TIME'))
  await expect(page.getByText('Pressveer i 1 t 20 min')).toBeVisible()
  await expect(steps(page)).toHaveCount(1)
  await expect(page.locator(':focus')).toHaveCount(1)
  await tap(page, says('Angre «Fødsel i gang» TIME'))
  await expect(names(page)).toHaveText(['B'])
  await expect(page).toHaveURL(url)
  await expect(heading(page)).toBeFocused()
  await page.reload()
  await expect(names(page)).toHaveText(['B'])
})

test('with the server stopped an undo on the page changes nothing and says so, until «Prøv igjen»', async ({ page, serve }) => {
  await openFarm(page, (await serve(4170, { SEED: 'A:80:20' })).url)
  await openPage(page, 'A')
  await page.route(calls, gone)
  await tap(page, says('Angre «Vannblære» TIME'))
  const frame = page.locator('.undo')
  await expect(frame).toHaveText(says('«Vannblære» TIME er ikke angret.Prøv igjen'))
  await expect(frame).toHaveCSS('border', '1px dashed rgb(115, 125, 116)')
  await expect(page.getByText('20 min siden vannblære')).toBeVisible()
  await expect(steps(page)).toHaveCount(2)
  await expect(page.locator(':focus')).toHaveCount(1)
  await link(page, 'I gang').tap()
  await expect(page.locator('.lv-undo'), 'the list says the same').toHaveText(says('A: Vannblære TIME er ikke angret.Prøv igjen'))
  await openPage(page, 'A')
  await page.unroute(calls, gone)
  await tap(page, 'Prøv igjen')
  await expect(page.getByText('Pressveer i 1 t 20 min')).toBeVisible()
  await expect(button(page, says('Angre «Fødsel i gang» TIME'))).toBeVisible()
})

test('an undo on the page after a newer step on the other phone is refused with the reason', async ({ page, browser, serve }) => {
  const { url } = await serve(4171, { SEED: 'A:80:20' })
  await openFarm(page, url)
  await openPage(page, 'A')
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await openFarm(other, url)
  await tap(other, 'Lam født, A')
  await tap(page, says('Angre «Vannblære» TIME'))
  const frame = page.locator('.undo')
  await expect(frame).toHaveText(says('«Vannblære» TIME er ikke angret. Siste steg er «Lam født» TIME.Forkast'))
  await tap(page, 'Forkast')
  await expect(frame).toHaveText(says('Angre «Lam født» TIME'))
  await expect(heading(page)).toBeFocused()

  await tap(other, 'Ferdig, A')
  await tap(page, says('Angre «Lam født» TIME'))
  await expect(frame).toHaveText(says('«Lam født» TIME er ikke angret. Fødselen er ferdig TIME.Forkast'))
  await expect(steps(page).last(), 'the page is now the finished lambing’s').toHaveText(says('TIME Ferdig'))
  await tap(page, 'Forkast')
  await expect(frame).toHaveText(says('Angre «Ferdig» TIME'))
})
