import { expect, type Page, type Route } from '@playwright/test'
import { openFarm, test } from './serve'

// What the farmer sees when a tap doesn't get through, and how it is saved later.

const calls = '**/_serverFn/**'
const lambing = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const noContact = (page: Page) => page.getByText('Ingen kontakt siden')
const osloTime = (at: number) => new Date(at).toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' })
const settle = (page: Page) => page.waitForTimeout(700) // taps wait 600 ms after the list changes

/** From here the server is gone, until the function that comes back is called. */
async function stopServer(page: Page) {
  const gone = (route: Route) => route.abort()
  await page.route(calls, gone)
  return async () => {
    await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0) // it would get through and save by itself
    await page.unroute(calls, gone)
  }
}

/** The times the page sends with its taps, in ms. */
function tapTimes(page: Page) {
  const times: number[] = []
  page.on('request', (request) => {
    const at = request.method() === 'POST' && request.postData()?.match(/\d{13}/)
    if (at) times.push(Number(at[0]))
  })
  return times
}

test('a step that is not saved says so and the old clock runs on, until «Prøv igjen» saves it with its first time', async ({ page, serve }) => {
  await openFarm(page, (await serve(4124, { SEED: 'A:50,B:70' })).url)
  const a = lambing(page, 'A')
  const frame = a.locator('.lv-unsaved')
  await expect(names(page)).toHaveText(['B', 'A'])
  await settle(page)
  const startServer = await stopServer(page)
  const steps = () => button(page, 'Vannblære, A').boundingBox()
  const before = await steps()
  const sent = tapTimes(page)

  await test.step('the message has the time of the tap and the time the clock runs from', async () => {
    await button(page, 'Vannblære, A').tap()
    await expect(frame).toBeVisible()
    const started = (await a.getByText(/^startet/).textContent())!.slice(-5)
    await expect(frame).toContainText(`«Vannblære» ${osloTime(sent[0])} er ikke lagret. Klokka går fortsatt fra ${started}.`)
    await expect(a).toContainText('Pressveer i 50 min')
    await expect(a).not.toContainText('siden vannblære')
    await expect(page.locator('.new')).toHaveCount(0)
    expect(await steps(), "that card's buttons stay put").toEqual(before)
    const gap = (await frame.boundingBox())!.y - (await a.locator('.lv-steps').boundingBox())!.y - (await a.locator('.lv-steps').boundingBox())!.height
    expect(gap).toBe(12)
  })

  await test.step('another step shares the message, and is sent after the first', async () => {
    await settle(page)
    await button(page, 'Ferdig, A').tap()
    await expect(frame).toContainText(/^«Vannblære» \d\d:\d\d og «Ferdig» \d\d:\d\d er ikke lagret\. Klokka går fortsatt fra/)
    await expect(a).toContainText('Pressveer i 50 min')
    await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør/i)
  })

  await test.step('tapping a failed step again tries again, with the first time', async () => {
    await settle(page)
    await startServer()
    await button(page, 'Vannblære, A').tap()
    await expect(page.getByRole('listitem').filter({ hasText: /^A ferdig \d\d:\d\d$/ }), 'the focus is on its line').toBeFocused()
    await expect(page.getByRole('listitem'), 'the line stands where the water bag put the lambing').toContainText(['A ferdig', 'B'])
    await expect(names(page)).toHaveText(['B'])
    expect(new Set(sent).size, 'one time for each step, however often it was sent').toBe(2)
    expect(sent.at(-1)).toBeGreaterThan(sent.at(-2)!)
  })
})

test('«Prøv igjen» saves the change with the time of the first tap, and «Forkast» changes nothing', async ({ page, serve }) => {
  await openFarm(page, (await serve(4125, { SEED: 'A:50,B:40' })).url)
  await expect(names(page)).toHaveText(['A', 'B'])
  await settle(page)
  const sent = tapTimes(page)
  const startServer = await stopServer(page)
  await button(page, 'Vannblære, A').tap()
  await expect(lambing(page, 'A')).toContainText('er ikke lagret')
  await page.getByLabel('Søye eller binge').fill('C')
  await button(page, 'Fødsel i gang').tap()
  await expect(lambing(page, 'C')).toContainText('er ikke lagret')
  const [waterBag, start] = new Set(sent)
  await startServer()
  const answers = () => page.waitForResponse((answer) => answer.request().method() === 'POST').then((answer) => answer.text())

  await settle(page)
  let answer = answers()
  await button(page, 'Prøv igjen, A').tap()
  expect(await answer, 'the time of the first tap is what the server has').toContain(`${waterBag}`)
  await expect(lambing(page, 'A')).toContainText('siden vannblære')
  await expect(lambing(page, 'A')).toBeFocused()
  await expect(lambing(page, 'A')).not.toContainText('ikke lagret')

  await settle(page)
  answer = answers()
  await button(page, 'Prøv igjen, C').tap()
  expect(await answer).toContain(`${start}`)
  await expect(lambing(page, 'C')).toContainText('2 timer')
  await expect(lambing(page, 'C')).toBeFocused()

  await settle(page)
  const startAgain = await stopServer(page)
  const barTop = (await page.locator('.dock').boundingBox())!.y
  await button(page, 'Vannblære, C').evaluate((el, top) => scrollBy(0, el.getBoundingClientRect().bottom - top + 4), barTop)
  await button(page, 'Vannblære, C').tap()
  await expect(lambing(page, 'C')).toContainText('er ikke lagret')
  const message = (await lambing(page, 'C').locator('.lv-unsaved').boundingBox())!
  expect(message.y + message.height, 'a message below the start bar comes into view').toBeLessThanOrEqual(barTop - 36) // less the contact line
  await startAgain()
  await settle(page)
  await button(page, 'Forkast, C').tap()
  await expect(lambing(page, 'C')).not.toContainText('er ikke lagret')
  await expect(lambing(page, 'C')).toBeFocused()
  await page.reload()
  await expect(lambing(page, 'C')).toContainText('Pressveer i 0 min')
  await expect(names(page)).toHaveText(['A', 'B', 'C'])
})

test('a start that is not saved is a card without a clock, in view, and another can be started', async ({ page, serve }) => {
  await openFarm(page, (await serve(4126, { SEED: 'A:50,B:40,C:30,D:0:0' })).url)
  const field = page.getByLabel('Søye eller binge')
  const card = lambing(page, 'Søye 2501')
  await expect(names(page)).toHaveText(['D', 'A', 'B', 'C'])
  const startServer = await stopServer(page)

  await test.step('it stands where its limit would put it', async () => {
    await field.fill('Søye 2501')
    await button(page, 'Fødsel i gang').tap()
    await expect(card).toHaveText(/^Søye 2501«Fødsel i gang» \d\d:\d\d er ikke lagret\. Ingen klokke går\.Prøv igjenForkast$/)
    await expect(names(page)).toHaveText(['D', 'A', 'B', 'C', 'Søye 2501'])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 fødsler i gang')
    const box = (await card.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual((await page.locator('.dock').boundingBox())!.y)
  })

  await test.step('the field is ready for the next one', async () => {
    await expect(field).toHaveValue('')
    await settle(page)
    await field.fill('Søye 2502')
    await button(page, 'Fødsel i gang').tap()
    await expect(lambing(page, 'Søye 2502')).toContainText('Ingen klokke går.')
    await expect(card).toContainText('Ingen klokke går.')
  })

  await test.step('«Prøv igjen» that fails keeps the message and the focus, and «Forkast» removes it', async () => {
    await settle(page)
    await button(page, 'Prøv igjen, Søye 2501').focus()
    await button(page, 'Prøv igjen, Søye 2501').tap()
    await expect(button(page, 'Prøv igjen, Søye 2501')).toHaveAttribute('aria-busy', 'false')
    await expect(card).toContainText('Ingen klokke går.')
    await expect(button(page, 'Prøv igjen, Søye 2501')).toBeFocused()
    await settle(page)
    await button(page, 'Forkast, Søye 2502').tap()
    await expect(lambing(page, 'Søye 2502')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await startServer()
    await page.reload()
    await expect(names(page)).toHaveText(['D', 'A', 'B', 'C'])
  })
})

test('«Ingen kontakt» stands from the first request that fails until one is answered, and moves no button', async ({ page, serve }) => {
  await openFarm(page, (await serve(4127, { SEED: 'A:50,B:40,C:30' })).url)
  await expect(names(page)).toHaveText(['A', 'B', 'C'])
  const opened = Date.now()
  const showAgain = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)) // where a shorter page would move everything
  const boxes = () => page.getByRole('button').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().y))
  const before = await boxes()
  await expect(noContact(page)).toHaveCount(0)

  const startServer = await stopServer(page)
  await page.evaluate(() => {
    const now = Date.now
    Date.now = () => now() + 7 * 60_000 // the phone comes out of the pocket 7 minutes later
  })
  await showAgain()
  await expect(noContact(page), 'the time of the last answer').toHaveText(new RegExp(`siden (${osloTime(opened)}|${osloTime(opened - 5000)})$`))
  await expect(page.locator('.dock')).toContainText('Ingen kontakt siden')
  expect(await boxes()).toEqual(before)

  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  const atTheBottom = await boxes()
  await startServer()
  await showAgain()
  await expect(noContact(page)).toHaveCount(0)
  expect(await boxes()).toEqual(atTheBottom)

  await stopServer(page)
  await page.evaluate(() => {
    const now = Date.now
    Date.now = () => now() + 26 * 3600_000
  })
  await showAgain()
  await expect(noContact(page), 'a time from another day has its date').toHaveText(/siden \d+\. [a-z]+ \d\d:\d\d$/)
})

test('the message comes when the first try gets no answer, not when the last one gives up', async ({ page, serve }) => {
  await openFarm(page, (await serve(4129, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  await settle(page)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  let posts = 0
  await page.route(calls, async (route) => {
    if (posts++ === 0) return route.abort()
    await held // a server that hangs
    await route.continue()
  })
  await button(page, 'Vannblære, A').tap()
  await expect(lambing(page, 'A')).toContainText('er ikke lagret. Klokka går fortsatt fra')
  await expect(button(page, 'Vannblære, A'), 'it is still being tried').toHaveAttribute('aria-busy', 'true')
  answer()
  await expect(lambing(page, 'A')).toContainText('0 min siden vannblære')
  await expect(lambing(page, 'A')).not.toContainText('er ikke lagret')
})

test('a message that is in view does not scroll the list, also when the top of its lambing is not', async ({ page, serve }) => {
  await openFarm(page, (await serve(4130, { SEED: 'A:50,B:40,C:30,D:20,E:10' })).url)
  await expect(names(page)).toHaveCount(5)
  await settle(page)
  await stopServer(page)
  const waterBag = button(page, 'Vannblære, B')
  await waterBag.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 80))
  const top = async (name: string) => (await button(page, name).boundingBox())!.y
  const before = await top('Vannblære, B')
  expect((await lambing(page, 'B').boundingBox())!.y, 'its top is above the screen').toBeLessThan(0)
  await waterBag.tap()
  await expect(lambing(page, 'B')).toContainText('er ikke lagret')
  expect(await top('Vannblære, B')).toBe(before)

  await settle(page)
  const again = await top('Prøv igjen, B')
  await button(page, 'Prøv igjen, B').tap()
  await settle(page)
  expect(await top('Prøv igjen, B'), 'also when «Prøv igjen» fails').toBe(again)
})

test('a step the server refuses gets the same message, and is no lost contact', async ({ page, serve }) => {
  await openFarm(page, (await serve(4128, { SEED: 'A:50' })).url)
  await expect(names(page)).toHaveText(['A'])
  await settle(page)
  let posts = 0
  let sawNoContact = false
  await page.route(calls, async (route) => {
    if (route.request().method() === 'POST') {
      posts++
      return route.continue({ postData: route.request().postData()!.replace(/\d{13}/, (at) => `${Number(at) + 600_000}`) }) // in the future
    }
    await page.waitForTimeout(100)
    sawNoContact = await noContact(page).isVisible()
    await route.continue()
  })
  await button(page, 'Vannblære, A').tap()
  await expect(lambing(page, 'A')).toContainText('er ikke lagret. Klokka går fortsatt fra')
  expect(sawNoContact).toBe(false)
  expect(posts, 'a refusal is not asked again').toBe(1)
})
