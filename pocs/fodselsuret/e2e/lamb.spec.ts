import { type Browser, expect, type Page, type Request, type Route } from '@playwright/test'
import { openFarm, test } from './serve'

// «Lam født» and the clock between lambs, also when a tap doesn't get through or the other phone was first.

const calls = '**/_serverFn/**'
const lambing = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const lamb = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Lam født, (.*, )?${name}$`) })
const frame = (page: Page) => page.locator('.lv-unsaved')
const settle = (page: Page) => page.waitForTimeout(700) // taps wait 600 ms after the list changes
const gone = (route: Route) => route.abort()
const idle = (page: Page) => expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
const osloTime = (at: number) => new Date(at).toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' })
const timeOf = (request: Request) => Number(request.postData()!.match(/\d{13}/)![0])

/** The changes the page asks for, from here on. */
function changes(page: Page) {
  const all: Request[] = []
  page.on('request', (request) => request.method() === 'POST' && request.postData()?.includes('"at"') && all.push(request))
  return all
}

async function openOther(browser: Browser, url: string) {
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await openFarm(other, url)
  return other
}

test('one tap on «Lam født» per lamb starts the 1-hour clock again, on both phones', async ({ page, browser, playwright, serve }) => {
  const { url } = await serve(4138, { SEED: 'Søye 2388:152:77:48,Binge 3:82:24,Past:200::70,Søye 2417:50' })
  const sent = changes(page)
  await openFarm(page, url)
  await expect(names(page)).toHaveText(['Past', 'Binge 3', 'Søye 2388', 'Søye 2417'])
  await expect(lambing(page, 'Past')).toContainText('10 min over 1 time')
  await expect(lambing(page, 'Past').locator('.lv-num')).toHaveCSS('color', 'rgb(255, 180, 61)')
  await expect(lambing(page, 'Søye 2388')).toContainText('12 min igjen til 1 time48 min siden siste lam')
  await expect(lamb(page, 'Søye 2388')).toHaveText(/^Lam født 1 lam, \d\d:\d\d$/)
  const waterBag = button(page, 'Vannblære, Søye 2417')

  await test.step('without a water bag first, and again for the twin', async () => {
    const [left, right] = [(await waterBag.boundingBox())!, (await lamb(page, 'Søye 2417').boundingBox())!]
    expect(right).toMatchObject({ y: left.y, width: left.width, height: 56 })
    expect(right.x - left.x - left.width).toBe(8)
    for (const count of [1, 2]) {
      await settle(page)
      await lamb(page, 'Søye 2417').tap()
      await expect(lamb(page, 'Søye 2417')).toHaveText(new RegExp(`^Lam født ${count} lam, \\d\\d:\\d\\d$`))
      await expect(lamb(page, 'Søye 2417')).toHaveAccessibleName(new RegExp(`^Lam født, ${count} lam \\d\\d:\\d\\d, Søye 2417$`))
      await expect(lambing(page, 'Søye 2417')).toContainText('1 t igjen til 1 time0 min siden siste lam Grense 1 time')
    }
    expect(await waterBag.boundingBox(), 'nothing in the row moves').toMatchObject({ x: left.x, width: left.width })
  })

  await test.step('after a water bag, and long after the last lamb', async () => {
    for (const name of ['Binge 3', 'Søye 2388']) {
      await settle(page)
      await lamb(page, name).tap()
      await expect(lambing(page, name)).toContainText('1 t igjen til 1 time0 min siden siste lam')
    }
  })

  await test.step('«Vannblære» stays in its place, greyed out, with the focus, and sends nothing', async () => {
    await expect(waterBag).toHaveText('Vannblære')
    await expect(waterBag).toHaveAttribute('aria-disabled', 'true')
    await expect(waterBag).toHaveCSS('color', 'rgb(170, 179, 170)')
    await expect(waterBag).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    const before = sent.length
    await settle(page)
    await waterBag.tap({ force: true })
    await waterBag.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    await expect(waterBag).toBeFocused()
    expect(sent).toHaveLength(before)
  })

  await test.step('it is the same after a reload and on a second phone', async () => {
    const other = await openOther(browser, url)
    await page.reload()
    for (const phone of [page, other]) {
      await expect(lambing(phone, 'Søye 2417')).toContainText('1 t igjen til 1 time')
      await expect(lamb(phone, 'Søye 2417')).toHaveText(/^Lam født 2 lam, \d\d:\d\d$/)
    }
  })

  await test.step('without the code it is refused, and changes nothing', async () => {
    const { cookie: session, 'content-length': _, ...headers } = await sent[0].allHeaders()
    const phone = await playwright.request.newContext()
    const data = sent[0].postData()!.replace(/[0-9a-f-]{36}/, crypto.randomUUID()).replace(/\d{13}/, `${Date.now()}`)
    const ask = async (cookie: string) => (await phone.fetch(sent[0].url(), { method: 'POST', headers: { ...headers, cookie }, data })).status()
    expect(await ask('')).toBe(401)
    await page.reload()
    await expect(lamb(page, 'Søye 2417')).toContainText('2 lam')
    expect(await ask(session), 'the same request with the code does log it').toBe(200)
    await page.reload()
    await expect(lamb(page, 'Søye 2417')).toContainText('3 lam')
  })
})

test('two lambs that are not saved share the message, and «Prøv igjen» saves both, in order', async ({ page, serve }) => {
  await openFarm(page, (await serve(4139, { SEED: 'A:50:20' })).url)
  await expect(names(page)).toHaveText(['A'])
  const sent = changes(page)
  await page.route(calls, gone)
  const taps: number[] = []
  for (const count of [1, 2]) {
    await settle(page)
    await lamb(page, 'A').tap()
    await expect(frame(page).locator('p')).toContainText(new RegExp(`^(«Lam født» \\d\\d:\\d\\d( og )?){${count}} er ikke lagret`))
    await idle(page)
    if (count === 1) taps.push(timeOf(sent[0]))
  }
  const since = await lambing(page, 'A').locator('.lv-logged .lv-sub').textContent()
  await expect(lambing(page, 'A')).toContainText('20 min siden vannblære')
  await expect(lamb(page, 'A')).toHaveText('Lam født')

  sent.length = 0
  await page.unroute(calls, gone)
  await settle(page)
  const message = (await frame(page).locator('p').textContent())!
  await button(page, 'Prøv igjen, A').tap()
  await expect(lamb(page, 'A')).toContainText('2 lam')
  await expect(frame(page)).toHaveCount(0)
  await expect(lambing(page, 'A')).toContainText('0 min siden siste lam')
  const [first, second, ...more] = sent.map(timeOf)
  expect(more).toHaveLength(0)
  expect(first, 'the first one keeps its time').toBe(taps[0])
  expect(second).toBeGreaterThan(first)
  expect(message).toBe(`«Lam født» ${osloTime(first)} og «Lam født» ${osloTime(second)} er ikke lagret. Klokka går fortsatt fra ${since}.`)
})

test('a lamb whose answer is lost is one lamb, also when it is sent again with its twin', async ({ page, serve }) => {
  await openFarm(page, (await serve(4140, { SEED: 'A:50,B:40' })).url)
  await expect(names(page)).toHaveText(['A', 'B'])
  const lose = async (route: Route) => {
    if (route.request().method() === 'POST') await route.fetch()
    await route.abort()
  }

  await test.step('the list tells that it was saved', async () => {
    const onlyList = (route: Route) => (route.request().method() === 'POST' ? lose(route) : route.continue())
    await page.route(calls, onlyList)
    for (const count of [1, 2]) {
      await settle(page)
      await lamb(page, 'A').tap()
      await expect(lamb(page, 'A')).toContainText(`${count} lam`)
      await expect(frame(page)).toHaveCount(0)
    }
    await page.unroute(calls, onlyList)
  })

  await test.step('nothing tells, and it is sent again', async () => {
    await settle(page)
    await page.route(calls, lose)
    await lamb(page, 'B').tap()
    await expect(lambing(page, 'B')).toContainText('er ikke lagret')
    await idle(page)
    await page.unroute(calls, lose)
    await settle(page)
    await lamb(page, 'B').tap()
    await expect(lamb(page, 'B')).toContainText('2 lam')
    await expect(frame(page)).toHaveCount(0)
    await page.reload()
    await expect(lamb(page, 'B')).toContainText('2 lam')
  })
})

test('a step the other phone was before with a lamb or «Ferdig» has the reason and only «Forkast»', async ({ page, browser, serve }) => {
  const { url } = await serve(4141, { SEED: 'A:50,B:40' })
  await openFarm(page, url)
  const other = await openOther(browser, url)
  for (const phone of [page, other]) await expect(names(phone)).toHaveText(['A', 'B'])
  const [mine, theirs] = [changes(page), changes(other)]
  await settle(page)

  await test.step('«Vannblære» after a lamb this phone has not seen', async () => {
    await lamb(other, 'B').tap()
    await expect(lamb(other, 'B')).toContainText('1 lam')
    await button(page, 'Vannblære, B').tap()
    await expect(frame(page)).toHaveText(`«Vannblære» ${osloTime(timeOf(mine[0]))} er ikke lagret. Siste steg er «Lam født» ${osloTime(timeOf(theirs[0]))}.Forkast`)
    await expect(lamb(page, 'B'), "the other phone's lamb is there").toContainText('1 lam')
    await expect(button(page, 'Vannblære, B')).toHaveAttribute('aria-disabled', 'true')
    await settle(page)
    await button(page, 'Forkast, B').tap()
    await expect(frame(page)).toHaveCount(0)
  })

  await test.step('«Lam født» on a lambing that is ended', async () => {
    await settle(other)
    await button(other, 'Ferdig, A').tap()
    await expect(names(other)).toHaveText(['B'])
    await settle(page)
    await lamb(page, 'A').tap()
    const ended = osloTime(timeOf(theirs[1]))
    const line = page.getByRole('listitem').filter({ hasText: /^A ferdig/ })
    await expect(line).toHaveText(`A ferdig ${ended}«Lam født» ${osloTime(timeOf(mine[1]))} er ikke lagret. Fødselen er ferdig ${ended}.Forkast`)
    await expect(line).toBeFocused()
    await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør|refused/i)
  })

  await test.step('nothing was changed', async () => {
    await page.reload()
    await expect(names(page)).toHaveText(['B'])
    await expect(button(page, 'Vannblære, B')).toHaveText('Vannblære')
    await expect(lamb(page, 'B')).toContainText('1 lam')
  })
})

test('the focus is not dropped when a lamb turns out to be saved and an older step is refused', async ({ page, browser, serve }) => {
  const { url } = await serve(4142, { SEED: 'B:40' })
  await openFarm(page, url)
  const other = await openOther(browser, url)
  for (const phone of [page, other]) await expect(names(phone)).toHaveText(['B'])
  await settle(other)
  await lamb(other, 'B').tap()
  await expect(lamb(other, 'B')).toContainText('1 lam')
  await button(page, 'Vannblære, B').tap()
  await expect(frame(page)).toContainText('Siste steg er «Lam født»')

  const lose = async (route: Route) => {
    if (route.request().method() === 'POST') await route.fetch()
    await route.abort()
  }
  await settle(page)
  await page.route(calls, lose)
  await lamb(page, 'B').tap()
  await expect(frame(page)).toHaveCount(2)
  await idle(page)
  await page.unroute(calls, lose)
  await button(page, 'Prøv igjen, B').focus()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(lamb(page, 'B')).toContainText('2 lam')
  await expect(frame(page), 'the refused one stays').toHaveCount(1)
  await expect(lambing(page, 'B')).toBeFocused()
})
