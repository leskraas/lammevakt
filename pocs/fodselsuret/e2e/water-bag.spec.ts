import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, type Request } from '@playwright/test'
import { openFarm, test } from './serve'

const lambing = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const waterBag = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Vannblære( \\d\\d:\\d\\d)?, ${name}$`) })
const calls = '**/_serverFn/**'
const AMBER = 'rgb(255, 180, 61)'

test('one tap on «Vannblære» puts the 30-minute clock in the place of the straining clock', async ({ page, browser, playwright, serve }) => {
  const seed = 'Straining:100,Tapped:50,Near:80:24,Past:90:40,E:20,F:10'
  const { url } = await serve(4121, { SEED: seed })
  const saves: Request[] = []
  page.on('request', (request) => request.method() === 'POST' && saves.push(request))
  await page.clock.install()
  await openFarm(page, url)
  const tapped = lambing(page, 'Tapped')
  const button = waterBag(page, 'Tapped')

  await test.step('the limit that is reached first is first, whichever clock it is on', async () => {
    await expect(names(page)).toHaveText(['Past', 'Near', 'Straining', 'Tapped', 'E', 'F'])
    await expect(lambing(page, 'Near')).toContainText('6 min igjen til 30 min')
    await expect(lambing(page, 'Near')).toContainText('24 min siden vannblære')
    await expect(lambing(page, 'Near').locator('.lv-num')).not.toHaveCSS('color', AMBER)
    await expect(lambing(page, 'Past')).toContainText('10 min over 30 min')
    await expect(lambing(page, 'Past').locator('.lv-num')).toHaveCSS('color', AMBER)
  })

  await test.step('the clock changes when the server has answered, and counts from the tap', async () => {
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route(calls, async (route) => {
      await held
      await route.continue()
    })
    await page.waitForTimeout(700) // taps on the list wait 600 ms after it changes. Not `fastForward`: the server refuses a tap from the next minute
    await button.focus()
    await button.tap()
    await expect(button).toHaveAttribute('aria-busy', 'true')
    await expect(button).toHaveCSS('background-color', 'rgb(58, 68, 59)')
    await expect(page.locator('[aria-busy=true]')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Fødsel i gang' }), 'the light button stays light').toHaveCSS('background-image', /gradient/)
    await button.tap({ force: true })
    await expect(tapped).toContainText('Pressveer i 50 min')
    answer()
    await expect(tapped).toContainText('30 min igjen til 30 min')
    await expect(tapped).toContainText('0 min siden vannblære')
    await expect(tapped).toContainText('Grense 30 min')
    expect(saves.filter((request) => request.postData()?.includes('"at"')), 'two taps are sent once').toHaveLength(1)
    await page.unroute(calls)
  })

  await test.step('the lambing moves alone in its tone, in view, with the focus on it', async () => {
    await expect(names(page)).toHaveText(['Past', 'Near', 'Straining', 'Tapped', 'E', 'F'])
    await expect(tapped).toHaveClass(/new/)
    await expect(page.locator('.new')).toHaveCount(1)
    await expect(button).toBeFocused()
    const box = (await tapped.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual((await page.locator('.dock').boundingBox())!.y)
  })

  await test.step('it stays in its place with its time, and cannot be logged again', async () => {
    await expect(button).toHaveText(/^Vannblære \d\d:\d\d$/)
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(button, 'no hand, since it does nothing').toHaveCSS('cursor', 'default')
    const sent = saves.length
    await page.clock.fastForward(700)
    await button.tap({ force: true })
    await page.waitForTimeout(200)
    expect(saves).toHaveLength(sent)
  })

  await test.step('it is the same after a reload and on a second phone', async () => {
    const other = await (await browser.newContext({ hasTouch: true })).newPage()
    await openFarm(other, url)
    await page.reload()
    for (const phone of [page, other]) {
      await expect(lambing(phone, 'Tapped')).toContainText('30 min igjen til 30 min')
      await expect(waterBag(phone, 'Tapped')).toHaveText(/^Vannblære \d\d:\d\d$/)
    }
  })

  await test.step('a lambing far down moves up past the ones it now comes before, and has the focus', async () => {
    await page.waitForTimeout(700) // the page woke up after the reload, and taps wait from then
    await page.route(calls, async (route) => {
      await page.evaluate(() => (document.activeElement as HTMLElement).blur()) // Safari never focuses a tapped button
      await route.continue()
    }, { times: 1 })
    await waterBag(page, 'F').tap()
    await expect(names(page)).toHaveText(['Past', 'Near', 'Straining', 'Tapped', 'F', 'E'])
    await expect(lambing(page, 'F')).toContainText('30 min igjen')
    await expect(lambing(page, 'F')).toBeFocused()
  })

  await test.step('without the code it is refused, and changes nothing', async () => {
    const save = saves.findLast((request) => request.postData()?.includes('"at"'))!
    const { cookie: session, 'content-length': _, ...headers } = await save.allHeaders()
    const phone = await playwright.request.newContext()
    // A new key, for the lambing E, which is number 5
    const data = save.postData()!.replace(/[0-9a-f-]{36}/, crypto.randomUUID()).replace(/("k":\["id".*?"s":)\d+/, '$15')
    const ask = async (cookie: string) => (await phone.fetch(save.url(), { method: 'POST', headers: { ...headers, cookie }, data })).status()
    expect(await ask('')).toBe(401)
    await page.reload()
    await expect(lambing(page, 'E')).toContainText('Pressveer i')
    expect(await ask(session), 'the same request with the code does log it').toBe(200)
    await page.reload()
    await expect(lambing(page, 'E')).toContainText('0 min siden vannblære')
  })
})

test('a logged «Vannblære» and «Lam født» say their time and their lambing, and axe finds nothing serious in the list', async ({ page, serve }) => {
  await openFarm(page, (await serve(4143, { SEED: 'Søye 2388:50:5,B:40,C:30::10' })).url)
  await expect(names(page)).toHaveText(['Søye 2388', 'C', 'B'])
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
  await expect(lambing(page, 'Søye 2388').locator('.lv-logged')).toHaveAccessibleName(/^Vannblære \d\d:\d\d, Søye 2388$/)
  await expect(waterBag(page, 'B')).toHaveAccessibleName('Vannblære, B')
  await expect(lambing(page, 'C').getByRole('button', { name: /^Lam født/ })).toHaveAccessibleName(/^Lam født, 1 lam \d\d:\d\d, C$/)
})

test('a «Vannblære» that is not saved leaves the clock running, and one whose answer is lost is one step', async ({ page, serve }) => {
  await openFarm(page, (await serve(4122, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  await page.waitForTimeout(700)
  await page.route(calls, (route) => route.abort())
  await waterBag(page, 'A').tap()
  await expect(waterBag(page, 'A')).toHaveAttribute('aria-disabled', 'false')
  await expect(lambing(page, 'A')).toContainText('Pressveer i 50 min')
  await page.unroute(calls)
  await page.waitForTimeout(700) // the message counts as a change of the list

  await page.route(calls, async (route) => {
    await route.fetch()
    await route.abort()
  }, { times: 1 })
  await waterBag(page, 'A').tap()
  await expect(lambing(page, 'A')).toContainText('0 min siden vannblære')
  await expect(names(page)).toHaveText(['A'])
})

test('a lambing that moves out of view after a tap is brought back, also when another phone was first or no answer came', async ({ page, browser, serve }) => {
  const { url } = await serve(4123, { SEED: Array.from({ length: 10 }, (_, i) => `Søye ${i}:${90 - i}`).join() })
  await openFarm(page, url)
  await expect(names(page)).toHaveCount(10)
  await page.addStyleTag({ content: '* { overflow-anchor: none }' }) // as in a browser without it: Chromium's own would hide a missing scroll
  const bar = (await page.locator('.dock').boundingBox())!

  const tapFromTheBottom = async (name: string) => {
    await page.waitForTimeout(700)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await waterBag(page, name).tap()
    await expect(lambing(page, name)).toContainText('siden vannblære')
    await expect(lambing(page, name)).toHaveClass(/new/)
    const box = (await lambing(page, name).boundingBox())!
    expect(box.y).toBeGreaterThan(-1) // the scroll stops on a whole pixel
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
  }

  await test.step('answered', () => tapFromTheBottom('Søye 9'))

  await test.step('another phone was first: its time is shown, not this one\'s', async () => {
    const other = await (await browser.newContext({ hasTouch: true })).newPage()
    await openFarm(other, url)
    await expect(names(other)).toHaveCount(10)
    await other.waitForTimeout(700)
    await other.route(calls, (route) => route.continue({ postData: route.request().postData()?.replace(/\d{13}/, (at) => `${Number(at) - 5 * 60_000}`) })) // tapped 5 minutes ago
    await waterBag(other, 'Søye 8').tap()
    await expect(lambing(other, 'Søye 8')).toContainText('5 min siden vannblære')
    await expect(lambing(page, 'Søye 8')).toContainText('Pressveer i')
    await tapFromTheBottom('Søye 8')
    await expect(lambing(page, 'Søye 8')).toContainText('5 min siden vannblære')
  })

  await test.step('it is saved, and every answer is lost', async () => {
    await page.route(calls, async (route) => {
      if (route.request().method() === 'GET') return route.continue()
      await route.fetch()
      await route.abort()
    })
    await tapFromTheBottom('Søye 7')
  })
})
