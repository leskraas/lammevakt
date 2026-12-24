import { AxeBuilder } from '@axe-core/playwright'
import { type Browser, expect, type Page, type Route } from '@playwright/test'
import { loseAnswer, openFarm, test } from './serve'

// The bar with «Angre» after each change, and what it says when the step could not be taken back.

const calls = '**/_serverFn/**'
const TIME = '\\d\\d:\\d\\d'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: new RegExp(`^${name}`) })
const bar = (page: Page) => page.locator('.lv-undo')
const settle = (page: Page) => page.waitForTimeout(700) // taps wait 600 ms after the list changes
const gone = (route: Route) => route.abort()
const says = (text: string) => new RegExp(`^${text.replaceAll('TIME', TIME)}$`)

const showAgain = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

async function tap(page: Page, name: string) {
  await settle(page)
  await button(page, name).tap()
  await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
}

async function openOther(browser: Browser, url: string) {
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await openFarm(other, url)
  return other
}

/** Nothing at the bottom lies over what has the focus, or over this. */
async function focusIsInView(page: Page, what = page.locator(':focus')) {
  const [box, bottom] = [(await what.boundingBox())!, (await page.locator('.bottom').boundingBox())!]
  expect(box.y + box.height).toBeLessThanOrEqual(bottom.y)
}

test('«Angre» takes back each kind of step, and the clock from before runs again, on both phones', async ({ page, browser, serve }) => {
  const { url } = await serve(4153, { SEED: 'Søye 2417:50,B:90:20' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['B', 'Søye 2417'])
  const ewe = row(page, 'Søye 2417')

  for (const [step, clock] of [['Vannblære', 'siden vannblære'], ['Lam født', 'siden siste lam']])
    await test.step(step, async () => {
      await tap(page, `${step}, Søye 2417`)
      await expect(ewe).toContainText(`0 min ${clock}`)
      await expect(bar(page)).toHaveText(says(`Søye 2417: ${step} TIMEAngre`))
      await focusIsInView(page)
      await tap(page, 'Angre, Søye 2417')
      await expect(ewe).toContainText('Pressveer i 50 min')
      await expect(ewe).toHaveClass(/new/)
      await expect(ewe).toBeFocused()
      await expect(bar(page)).toHaveCount(0)
    })

  await test.step('«Ferdig»: the lambing is back, once', async () => {
    await tap(page, 'Ferdig, Søye 2417')
    await expect(ewe).toHaveText(says('Søye 2417 ferdig TIME'))
    await expect(bar(page)).toHaveText(says('Søye 2417: Ferdig TIMEAngre'))
    await tap(page, 'Angre, Søye 2417')
    await expect(ewe).toHaveCount(1)
    await expect(ewe).toContainText('Pressveer i 50 min')
    await expect(ewe).toBeFocused()
  })

  await test.step('«Fødsel i gang»: the lambing leaves the list', async () => {
    await page.getByLabel('Søye eller binge').fill('C')
    await tap(page, 'Fødsel i gang')
    await expect(bar(page)).toHaveText(says('C: Fødsel i gang TIMEAngre'))
    await tap(page, 'Angre, C')
    await expect(names(page)).toHaveText(['B', 'Søye 2417'])
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  const other = await openOther(browser, url)
  await page.reload()
  for (const phone of [page, other]) {
    await expect(names(phone)).toHaveText(['B', 'Søye 2417'])
    await expect(row(phone, 'Søye 2417')).toContainText('Pressveer i 50 min')
  }
})

test('the bar lies 12 px above the start bar, has no timeout, and goes at the next tap or a reload', async ({ page, serve }) => {
  const long = 'Søye 2417 i bingen innerst til venstre'
  await openFarm(page, (await serve(4154, { SEED: `A:50,B:40,${long}:30` })).url)
  await expect(names(page)).toHaveCount(3)
  await tap(page, `Vannblære, ${long}`)
  await expect(bar(page)).toBeVisible()
  await focusIsInView(page)
  const [box, field] = [(await bar(page).boundingBox())!, (await page.getByLabel('Søye eller binge').boundingBox())!]
  expect(field.y - box.y - box.height).toBe(12)
  expect((await bar(page).locator('.whole').boundingBox())!.height, 'the step and its time are on one line').toBeLessThan(30)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  const last = (await page.getByRole('listitem').last().boundingBox())!
  expect(last.y + last.height, 'the end of the list can be seen').toBeLessThanOrEqual(box.y)

  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
  await page.clock.install()
  await page.clock.fastForward('30:00')
  await expect(bar(page)).toBeVisible()
  await page.reload()
  await expect(names(page)).toHaveCount(3)
  await expect(bar(page)).toHaveCount(0)

  await settle(page)
  const top = (await page.locator('.dock').boundingBox())!.y
  await button(page, 'Ferdig, A').evaluate((el: HTMLElement, top) => {
    document.body.style.paddingTop = '900px' // room to have it right above the start bar
    scrollBy(0, el.getBoundingClientRect().bottom - top)
    el.click() // Playwright's tap would scroll it to the middle first
  }, top)
  await expect(bar(page)).toContainText('A: Ferdig')
  await expect(row(page, 'A')).toBeFocused()
  await focusIsInView(page) // the bar came where the line was
  await page.route(calls, gone)
  await tap(page, 'Vannblære, B')
  await expect(bar(page), 'also when the next step is not saved').toHaveCount(0)
})

test('with the text at 200 % a step and its time still share a line, and the bar leaves room for the list', async ({ page, serve }) => {
  await page.setViewportSize({ width: 195, height: 422 })
  await openFarm(page, (await serve(4159)).url)
  await page.getByLabel('Søye eller binge').fill('Søye 2417 i bingen innerst')
  await tap(page, 'Fødsel i gang')
  await expect(bar(page)).toBeVisible()
  expect((await bar(page).locator('.whole').boundingBox())!.height).toBeLessThan(30)
  expect((await bar(page).boundingBox())!.height).toBeLessThan(422 / 2)
})

test('two lambs saved together share the bar, and «Angre» takes back only the last', async ({ page, serve }) => {
  await openFarm(page, (await serve(4155, { SEED: 'A:50:20' })).url)
  await expect(names(page)).toHaveText(['A'])
  await page.route(calls, gone)
  await tap(page, 'Lam født, A')
  await tap(page, 'Lam født, A')
  await page.unroute(calls, gone)
  await tap(page, 'Prøv igjen, A')
  await expect(bar(page)).toHaveText(says('A: Lam født TIME og TIMEAngre'))
  await tap(page, 'Angre, A')
  await expect(row(page, 'A')).toContainText(/1 lam, \d\d:\d\d/)
  await expect(row(page, 'A')).toBeFocused()
  await expect(bar(page)).toHaveText(says('A: Lam født TIMEAngre'))
  await tap(page, 'Angre, A')
  await expect(row(page, 'A')).toContainText('20 min siden vannblære')
  await expect(bar(page)).toHaveCount(0)
})

test('without an answer the step stays and the bar says so, until «Prøv igjen» takes it back once', async ({ page, serve }) => {
  await openFarm(page, (await serve(4156, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  await tap(page, 'Vannblære, A')
  await expect(bar(page)).toHaveCSS('border-style', 'none')
  await page.evaluate(() => (document.body.style.paddingTop = '900px')) // the lambing is the last on a long page
  await page.route(calls, gone)
  await button(page, 'Angre, A').focus()
  await tap(page, 'Angre, A')
  await expect(bar(page)).toHaveText(says('A: Vannblære TIME er ikke angret.Prøv igjen'))
  await expect(bar(page)).toHaveCSS('border', '1px dashed rgb(115, 125, 116)')
  await expect(bar(page).locator('svg')).toHaveCount(0)
  await expect(row(page, 'A')).toContainText('0 min siden vannblære')
  await expect(page.getByText('Ingen kontakt siden')).toBeVisible()
  await expect(button(page, 'Prøv igjen, A')).toBeFocused()
  await focusIsInView(page, row(page, 'A'))

  await page.unroute(calls, gone)
  await page.route(calls, loseAnswer, { times: 1 }) // it is undone, and the page asks again
  await tap(page, 'Prøv igjen, A')
  await expect(row(page, 'A')).toContainText('Pressveer i 50 min')
  await expect(bar(page)).toHaveCount(0)
})

test('an undo after a newer step on the other phone is refused with the reason, until «Forkast»', async ({ page, browser, serve }) => {
  const { url } = await serve(4157, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['A', 'B'])
  await tap(page, 'Vannblære, A')
  const other = await openOther(browser, url)
  await tap(other, 'Lam født, A')
  await expect(row(other, 'A')).toContainText('1 lam')
  await button(page, 'Angre, A').focus()
  await tap(page, 'Angre, A')
  const refused = says('A: Vannblære TIME er ikke angret\\. Siste steg er «Lam født» TIME\\.Forkast')
  await expect(bar(page)).toHaveText(refused)
  for (const part of await bar(page).locator('.whole').all()) expect((await part.boundingBox())!.height, 'a step and its time are on one line').toBeLessThan(30)
  await expect(row(page, 'A')).toContainText('0 min siden siste lam')
  await expect(row(page, 'A')).toBeFocused()
  await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør|refused/i)

  await test.step('it stays when the list is fetched again and at the next step, which has its own bar', async () => {
    await showAgain(page)
    await tap(page, 'Vannblære, B')
    await expect(bar(page)).toHaveText([refused, says('B: Vannblære TIMEAngre')])
    await focusIsInView(page)
    await tap(page, 'Forkast, A')
    await expect(bar(page)).toHaveText(says('B: Vannblære TIMEAngre'))
    await expect(row(page, 'A')).toBeFocused()
  })
  await other.reload()
  await expect(row(other, 'A'), 'nothing was changed').toContainText(/Vannblære \d\d:\d\d.*1 lam/)
})

test('a «Ferdig» or «Lam født» undone on one phone lets the other try its refused step again', async ({ page, browser, serve }) => {
  const { url } = await serve(4158, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['A', 'B'])
  const other = await openOther(browser, url)
  for (const [step, name, reason] of [['Ferdig', 'A', 'Fødselen er ferdig'], ['Lam født', 'B', 'Siste steg er «Lam født»']])
    await test.step(step, async () => {
      await tap(other, `${step}, ${name}`)
      await tap(page, `Vannblære, ${name}`)
      await expect(row(page, name)).toContainText(reason)
      await tap(other, `Angre, ${name}`)
      await expect(names(other)).toHaveText(['A', 'B'])
      await showAgain(page)
      await expect(names(page)).toHaveText(['A', 'B'])
      await expect(row(page, name)).toHaveCount(1)
      await expect(row(page, name)).toContainText('er ikke lagret. Klokka går fortsatt fra')
      await tap(page, `Prøv igjen, ${name}`)
      await expect(row(page, name)).toContainText('siden vannblære')
      await other.reload()
    })
})

test('a step on a lambing whose start the other phone undid says so, and never that it is «ferdig»', async ({ page, browser, serve }) => {
  const { url } = await serve(4160, { SEED: 'A:50' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['A'])
  for (const step of ['Vannblære', 'Ferdig'])
    await test.step(step, async () => {
      await page.getByLabel('Søye eller binge').fill('C')
      await tap(page, 'Fødsel i gang')
      const other = await openOther(browser, url)
      await tap(page, 'Angre, C')
      await tap(other, `${step}, C`)
      const undone = says(`C«${step}» TIME er ikke lagret\\. «Fødsel i gang» TIME er angret\\.Forkast`)
      await expect(row(other, 'C')).toHaveText(undone)
      await expect(row(other, 'C')).toBeFocused()

      let posts = 0
      other.on('request', (request) => request.method() === 'POST' && posts++)
      const listed = other.waitForResponse(calls)
      await showAgain(other)
      await listed
      await settle(other)
      await expect(row(other, 'C')).toHaveText(undone)
      expect(posts, 'the page has the reason, and does not ask again').toBe(0)
      await tap(other, 'Forkast, C')
      await expect(row(other, 'C')).toHaveCount(0)
      await expect(other.getByRole('heading', { level: 1 })).toBeFocused()
    })
})

test('a step waiting for contact when the other phone undid the start gets that reason', async ({ page, browser, serve }) => {
  const { url } = await serve(4161, { SEED: 'A:50' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['A'])
  await page.getByLabel('Søye eller binge').fill('C')
  await tap(page, 'Fødsel i gang')
  const other = await openOther(browser, url)
  await expect(names(other)).toHaveText(['A', 'C'])
  await other.route(calls, gone)
  await tap(other, 'Vannblære, C')
  await tap(page, 'Angre, C')
  await other.unroute(calls, gone)
  await showAgain(other)
  await expect(row(other, 'C')).toHaveText(says('C«Vannblære» TIME er ikke lagret\\. «Fødsel i gang» TIME er angret\\.Forkast'))
})

test('the bar follows the list: an undo that was saved without an answer is no longer «ikke angret»', async ({ page, serve }) => {
  await openFarm(page, (await serve(4162, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])

  await test.step('the list comes later', async () => {
    await tap(page, 'Vannblære, A')
    await page.route(calls, loseAnswer)
    await button(page, 'Angre, A').focus()
    await tap(page, 'Angre, A')
    await expect(bar(page)).toContainText('er ikke angret')
    await page.unroute(calls, loseAnswer)
    await showAgain(page)
    await expect(row(page, 'A')).toContainText('Pressveer i 50 min')
    await expect(bar(page)).toHaveCount(0)
    await expect(row(page, 'A')).toBeFocused()
  })

  await test.step('an undone start is not in the list, so the page asks once more', async () => {
    await page.getByLabel('Søye eller binge').fill('C')
    await tap(page, 'Fødsel i gang')
    await page.route(calls, (route) => (route.request().method() === 'POST' ? loseAnswer(route) : route.continue()), { times: 2 })
    await tap(page, 'Angre, C')
    await expect(names(page)).toHaveText(['A'])
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })
})

test('a refused undo can be tried again when the other phone takes its «Ferdig» back', async ({ page, browser, serve }) => {
  const { url } = await serve(4163, { SEED: 'A:50' })
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['A'])
  await tap(page, 'Vannblære, A')
  const other = await openOther(browser, url)
  await tap(other, 'Ferdig, A')
  await tap(page, 'Angre, A')
  await expect(bar(page)).toHaveText(says('A: Vannblære TIME er ikke angret\\. Fødselen er ferdig TIME\\.Forkast'))
  await tap(other, 'Angre, A')
  await showAgain(page)
  await expect(bar(page)).toHaveText(says('A: Vannblære TIME er ikke angret\\.Prøv igjen'))
  await tap(page, 'Prøv igjen, A')
  await expect(row(page, 'A')).toContainText('Pressveer i 50 min')
  await expect(bar(page)).toHaveCount(0)
})

test('a step that is found to be saved after all gets its bar too', async ({ page, serve }) => {
  await openFarm(page, (await serve(4164, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])

  await test.step('by the list', async () => {
    await page.route(calls, loseAnswer)
    await tap(page, 'Vannblære, A')
    await expect(row(page, 'A')).toContainText('er ikke lagret')
    await page.unroute(calls, loseAnswer)
    await showAgain(page)
    await expect(bar(page)).toHaveText(says('A: Vannblære TIMEAngre'))
  })

  await test.step('a «Ferdig» after a «Lam født», by a later answer', async () => {
    await page.route(calls, gone)
    await tap(page, 'Lam født, A')
    await tap(page, 'Ferdig, A')
    await page.unroute(calls, gone)
    let posts = 0
    await page.route(calls, (route) => (route.request().method() === 'POST' && [2, 3].includes(++posts) ? loseAnswer(route) : route.continue()))
    await tap(page, 'Prøv igjen, A')
    await expect(row(page, 'A')).toHaveText(says('A ferdig TIME'))
    await expect(bar(page)).toHaveText(says('A: Lam født TIME og Ferdig TIMEAngre'))
    await tap(page, 'Angre, A')
    await expect(row(page, 'A')).toContainText('1 lam')
  })
})

test('without the code an undo is refused, and changes nothing', async ({ page, playwright, serve }) => {
  await openFarm(page, (await serve(4165, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  await tap(page, 'Vannblære, A')
  await page.route(calls, gone)
  const sent = page.waitForRequest((request) => request.method() === 'POST')
  await tap(page, 'Angre, A')
  const undo = await sent
  await page.unroute(calls, gone)
  const { cookie: session, 'content-length': _, ...headers } = await undo.allHeaders()
  const phone = await playwright.request.newContext()
  const ask = async (cookie: string) => (await phone.fetch(undo.url(), { method: 'POST', headers: { ...headers, cookie }, data: undo.postData()! })).status()
  expect(await ask('')).toBe(401)
  await page.reload()
  await expect(row(page, 'A')).toContainText('0 min siden vannblære')
  expect(await ask(session), 'the same request with the code does undo it').toBe(200)
  await page.reload()
  await expect(row(page, 'A')).toContainText('Pressveer i 50 min')
})
