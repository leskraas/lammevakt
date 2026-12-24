import { type Browser, expect, type Page, type Request, type Route } from '@playwright/test'
import { CODE, loseAnswer, openFarm, test } from './serve'

// What the farmer sees when the other phone was first and the server refuses the tap, at once or
// when it has waited for contact.

const calls = '**/_serverFn/**'
const MINUTE = 60_000
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: new RegExp(`^${name}`) })
const osloTime = (at: number) => new Date(at).toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' })
const settle = (page: Page) => page.waitForTimeout(700) // taps wait 600 ms after the list changes
const gone = (route: Route) => route.abort()

async function showAgain(page: Page) {
  const answered = page.waitForResponse(calls)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await (await answered).finished()
  await settle(page)
}

/** Taps as if it was some minutes ago, and gives the time that was sent. */
async function tap(page: Page, name: string, minutesAgo = 0) {
  await settle(page)
  const post = page.waitForRequest((request) => request.method() === 'POST')
  await page.evaluate((ms) => {
    const now = Date.now
    const early = () => {
      let asked = 0 // the page first asks whether it is too soon after a change, and then for the time of the tap
      Date.now = () => now() - (asked++ ? ms : 0)
      setTimeout(() => (Date.now = now))
    }
    document.addEventListener('click', early, { capture: true, once: true })
  }, minutesAgo * MINUTE)
  await button(page, name).tap()
  const request = await post
  await expect(page.locator('[aria-busy=true]'), 'no try is still on its way').toHaveCount(0)
  return { request, time: osloTime(Number(request.postData()!.match(/\d{13}/)![0])) }
}

async function twoPhones(page: Page, browser: Browser, url: string, lambings: string[]) {
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  for (const phone of [page, other]) {
    await openFarm(phone, url)
    await expect(names(phone)).toHaveText(lambings)
  }
  return other
}

async function onlyDiscard(page: Page, name: string) {
  await expect(row(page, name).locator('.lv-unsaved').getByRole('button')).toHaveText(['Forkast'])
  await expect(button(page, `Forkast, ${name}`)).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør|refused/i)
}

test('a «Vannblære» after the other phone ended the lambing stands under its «ferdig» line, until «Forkast»', async ({ page, browser, playwright, serve }) => {
  const { url, log } = await serve(4131, { SEED: 'Søye 2388:50,B:40' })
  const other = await twoPhones(page, browser, url, ['Søye 2388', 'B'])
  const ended = await tap(other, 'Ferdig, Søye 2388', 3)
  const refused = await tap(page, 'Vannblære, Søye 2388')
  const ewe = row(page, 'Søye 2388')
  const message = `Søye 2388 ferdig ${ended.time}«Vannblære» ${refused.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`

  await expect(ewe).toHaveText(message)
  await expect(ewe).toBeFocused()
  await onlyDiscard(page, 'Søye 2388')

  await test.step('it stays when the list is fetched again and another lambing is started', async () => {
    await showAgain(page)
    await expect(ewe).toHaveText(message)
    await page.getByLabel('Søye eller binge').fill('C')
    await button(page, 'Fødsel i gang').tap()
    await expect(names(page)).toHaveText(['B', 'C'])
    await expect(ewe).toHaveText(message)
  })

  await test.step('«Forkast» leaves the line, with the focus', async () => {
    await settle(page)
    await button(page, 'Forkast, Søye 2388').tap()
    await expect(ewe).toHaveText(`Søye 2388 ferdig ${ended.time}`)
    await expect(ewe).toBeFocused()
    await showAgain(other)
    await expect(names(other), 'the other phone has the same lambings').toHaveText(['B', 'C'])
    await expect(row(other, 'Søye 2388')).toHaveText(`Søye 2388 ferdig ${ended.time}`)
  })

  await test.step('the answer has the reason as data, and none without the code', async () => {
    const phone = await playwright.request.newContext()
    const { cookie: session, 'content-length': _, ...headers } = await refused.request.allHeaders()
    const ask = (cookie: string) => phone.fetch(refused.request.url(), { method: 'POST', headers: { ...headers, cookie }, data: refused.request.postData()! })
    const withCode = await ask(session)
    expect(withCode.status()).toBe(200)
    const answer = await withCode.text()
    expect(answer).toContain('finished')
    expect(answer).toContain(ended.request.postData()!.match(/\d{13}/)![0])
    expect(answer).not.toMatch(/was refused|for lambing|actions\.server/)
    expect(log()).toContain('water_bag was refused for lambing 1')
    const nobody = await ask('')
    expect(nobody.status()).toBe(401)
    expect(await nobody.text()).not.toMatch(/finished|refused/i)
  })
})

test('a «Ferdig» from before the other phone\'s «Vannblære» is refused, and says so until «Forkast»', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4132, { SEED: 'A:50,B:10' })).url, ['A', 'B'])
  const a = row(page, 'A')
  await page.route(calls, gone)
  const early = await tap(page, 'Ferdig, A', 5)
  await expect(a).toContainText(`«Ferdig» ${early.time} er ikke lagret. Klokka går fortsatt fra`)
  const waterBag = await tap(other, 'Vannblære, A', 4)
  await page.unroute(calls, gone)
  await tap(page, 'Prøv igjen, A')

  const message = `«Ferdig» ${early.time} er ikke lagret. Siste steg er «Vannblære» ${waterBag.time}.`
  await expect(a.locator('.lv-unsaved p')).toHaveText(message)
  await expect(a).toContainText('4 min siden vannblære')
  await expect(a).toBeFocused()
  await onlyDiscard(page, 'A')

  await test.step('a step that can still be saved has its own frame', async () => {
    await page.route(calls, gone)
    const late = await tap(page, 'Ferdig, A')
    await expect(a.locator('.lv-unsaved')).toHaveText([`${message}Forkast`, `«Ferdig» ${late.time} er ikke lagret. Klokka går fortsatt fra ${waterBag.time}.Prøv igjenForkast`])
    await page.unroute(calls, gone)
    await settle(page)
    await a.locator('.lv-unsaved').last().getByRole('button', { name: 'Forkast' }).tap()
  })

  await test.step('it stays when the list is fetched again and another lambing is started', async () => {
    await showAgain(page)
    await page.getByLabel('Søye eller binge').fill('C')
    await button(page, 'Fødsel i gang').tap()
    await expect(names(page)).toHaveText(['A', 'B', 'C'])
    await expect(a.locator('.lv-unsaved')).toHaveText(`${message}Forkast`)
  })

  await test.step('also when the other phone then ends the lambing, with that as the reason', async () => {
    const ended = await tap(other, 'Ferdig, A')
    await showAgain(page)
    await expect(a).toHaveText(`A ferdig ${ended.time}«Ferdig» ${early.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
    await button(page, 'Forkast, A').tap()
    await expect(a).toHaveText(`A ferdig ${ended.time}`)
    await expect(a).toBeFocused()
  })
})

test('a refused «Ferdig» is discarded without a change, and one on a finished lambing is no refusal', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4133, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])

  await test.step('«Forkast» on an ongoing lambing', async () => {
    await tap(other, 'Vannblære, A', 2)
    await tap(page, 'Ferdig, A', 5)
    await expect(row(page, 'A')).toContainText('Siste steg er «Vannblære»')
    await settle(page)
    await button(page, 'Forkast, A').tap()
    await expect(page.locator('.lv-unsaved')).toHaveCount(0)
    await expect(row(page, 'A')).toBeFocused()
    await showAgain(other)
    await expect(row(other, 'A')).toContainText('2 min siden vannblære')
  })

  await test.step('«Ferdig» on both phones: the first time, and no message', async () => {
    const first = await tap(other, 'Ferdig, B', 3)
    await tap(page, 'Ferdig, B')
    await expect(row(page, 'B')).toHaveText(`B ferdig ${first.time}`)
    await expect(page.locator('.lv-unsaved')).toHaveCount(0)
  })

  await test.step('a refused step does not stop the one after it', async () => {
    const posts: Request[] = []
    await page.route(calls, gone)
    const waterBag = await tap(page, 'Vannblære, C')
    await tap(page, 'Ferdig, C')
    const ended = await tap(other, 'Ferdig, C', 1)
    await page.unroute(calls, gone)
    page.on('request', (request) => request.method() === 'POST' && posts.push(request))
    await tap(page, 'Prøv igjen, C')
    await expect(row(page, 'C')).toHaveText(`C ferdig ${ended.time}«Vannblære» ${waterBag.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
    expect(posts).toHaveLength(2)
  })
})

test('a refused step never leaves the screen when only the list gets through, and has the time from the list', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4134, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  const onlyList = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())

  await test.step('refused before the other phone ended the lambing', async () => {
    await tap(other, 'Vannblære, A', 2)
    const early = await tap(page, 'Ferdig, A', 5)
    const ended = await tap(other, 'Ferdig, A')
    await page.route(calls, onlyList)
    await button(page, 'Forkast, A').focus()
    await showAgain(page)
    await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}«Ferdig» ${early.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
    await expect(row(page, 'A')).toBeFocused()
    await page.unroute(calls, onlyList)
    await showAgain(page)
    await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}«Ferdig» ${early.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
  })

  await test.step('tapped after the other phone ended it', async () => {
    const ended = await tap(other, 'Ferdig, B', 1)
    await page.route(calls, onlyList)
    const late = await tap(page, 'Vannblære, B')
    await expect(row(page, 'B')).toHaveText(`B ferdig ${ended.time}«Vannblære» ${late.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
    await expect(row(page, 'B')).toBeFocused()
    await page.unroute(calls, onlyList)
    await showAgain(page)
    await expect(row(page, 'B')).toHaveText(`B ferdig ${ended.time}«Vannblære» ${late.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
  })
})

test('a step whose answers were all lost is saved after all, also when the lambing was ended after it', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4135, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  let ended = { time: '' }
  let posts = 0
  const loseAnswers = async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await route.fetch()
    if (++posts === 2) {
      await showAgain(other)
      ended = await tap(other, 'Ferdig, A')
    }
    return posts > 2 ? route.continue() : route.abort()
  }
  await page.route(calls, loseAnswers)
  await tap(page, 'Vannblære, A')
  await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}`)
  await expect(row(page, 'A')).toBeFocused()
})

test('a «ferdig» line that comes after the list pauses the taps, so none lands on another lambing', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4136, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  await page.route(calls, gone)
  await tap(page, 'Ferdig, A')
  await tap(other, 'Ferdig, A')
  await page.unroute(calls, gone)
  await page.route(calls, async (route) => {
    if (route.request().method() === 'POST') await page.waitForTimeout(1500)
    await route.continue()
  })
  const posts: string[] = []
  page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
  await page.evaluate(() => {
    const early = () => {
      if (!document.querySelector('.finished')) return void requestAnimationFrame(early)
      document.querySelector<HTMLElement>('[aria-label="Ferdig, B"]')!.click()
    }
    early()
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(row(page, 'A')).toHaveText(/^A ferdig \d\d:\d\d$/)
  await settle(page)
  expect(posts, 'only the question about A').toHaveLength(1)
  await expect(names(page)).toHaveText(['B'])
  await page.unrouteAll({ behavior: 'wait' })
})

test('a step that waited for contact says why it was refused, when the other phone ended the lambing meanwhile', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4144, { SEED: 'Søye 2388:50,B:40,C:30' })).url, ['Søye 2388', 'B', 'C'])
  await page.route(calls, gone)
  const waterBag = await tap(page, 'Vannblære, Søye 2388', 4)
  await tap(page, 'Vannblære, B', 3)
  await tap(page, 'Ferdig, B', 2)
  await tap(page, 'Ferdig, C', 2)
  await expect(page.locator('.lv-unsaved')).toHaveCount(3)
  const ended = await tap(other, 'Ferdig, Søye 2388', 1)
  const endedB = await tap(other, 'Ferdig, B', 1)
  const endedC = await tap(other, 'Ferdig, C', 1)
  await button(page, 'Vannblære, Søye 2388').focus()
  await page.unroute(calls, gone)
  await showAgain(page)

  const ewe = row(page, 'Søye 2388')
  const message = `Søye 2388 ferdig ${ended.time}«Vannblære» ${waterBag.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`
  await expect(ewe).toHaveText(message)
  await expect(ewe, 'the lambing with the focus is now its line').toBeFocused()
  await onlyDiscard(page, 'Søye 2388')

  await test.step('a waiting «Ferdig» gets the first time, and no message', async () => {
    await expect(row(page, 'C')).toHaveText(`C ferdig ${endedC.time}`)
    await expect(row(page, 'B')).toHaveText(new RegExp(`^B ferdig ${endedB.time}«Vannblære» \\d\\d:\\d\\d er ikke lagret\\. Fødselen er ferdig ${endedB.time}\\.Forkast$`))
  })

  await test.step('it stays until «Forkast», and nothing on the server has changed', async () => {
    await showAgain(page)
    await expect(ewe).toHaveText(message)
    await button(page, 'Forkast, Søye 2388').tap()
    await expect(ewe).toHaveText(`Søye 2388 ferdig ${ended.time}`)
    await expect(ewe).toBeFocused()
    await showAgain(other)
    await expect(names(other)).toHaveCount(0)
    await expect(row(other, 'Søye 2388')).toHaveText(`Søye 2388 ferdig ${ended.time}`)
  })
})

test('a waiting step that was saved before the lambing ended gets no message', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4145, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  await page.route(calls, loseAnswer)
  await tap(page, 'Vannblære, A')
  await expect(row(page, 'A')).toContainText('er ikke lagret. Klokka går fortsatt fra')
  await showAgain(other)
  await expect(row(other, 'A')).toContainText('0 min siden vannblære')
  const ended = await tap(other, 'Ferdig, A')
  await button(page, 'Forkast, A').focus()
  await page.unroute(calls, loseAnswer)
  await showAgain(page)
  await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}`)
  await expect(row(page, 'A'), 'its button is gone, and the line has the focus').toBeFocused()
})

test('an unsaved step stays when contact is lost between the list and the reason, also through the code screen', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4146, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  await page.route(calls, gone)
  const waterBag = await tap(page, 'Vannblære, A', 2)
  await tap(page, 'Ferdig, B', 2)
  const ended = await tap(other, 'Ferdig, A', 1)
  const endedB = await tap(other, 'Ferdig, B', 1)
  await page.unroute(calls, gone)
  const onlyList = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())
  await page.route(calls, onlyList)
  const unanswered = `A ferdig ${ended.time}«Vannblære» ${waterBag.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`

  await showAgain(page)
  await expect(row(page, 'A')).toHaveText(unanswered)
  await expect(row(page, 'B')).toHaveText(`B ferdig ${endedB.time}`)
  await showAgain(page)
  await expect(row(page, 'A'), 'and at the next list too').toHaveText(unanswered)
  await expect(names(page)).toHaveText(['C'])

  await page.unroute(calls, onlyList)
  await test.step('the code screen comes in between', async () => {
    const cookies = await page.context().cookies()
    await page.context().clearCookies()
    await showAgain(page)
    await expect(page.getByLabel('Gårdskode')).toBeVisible()
    await page.context().addCookies(cookies)
    await page.getByLabel('Gårdskode').fill(CODE)
    await button(page, 'Åpne').tap()
  })
  await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}«Vannblære» ${waterBag.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
  await expect(row(page, 'B')).toHaveText(`B ferdig ${endedB.time}`)
  await onlyDiscard(page, 'A')
})

test('a step on its way stays when the list comes first, without its lambing, and contact is then lost', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4149, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  const ended = await tap(other, 'Ferdig, A', 2)
  let held: Route[] = []
  const hold = (route: Route) => (route.request().method() === 'POST' ? void held.push(route) : route.continue())
  /** Taps, and the list comes while the server has not answered the tap. */
  const tapThenList = async (name: string) => {
    await settle(page)
    await button(page, name).tap()
    await expect.poll(() => held.length).toBe(1)
    await showAgain(page)
  }
  const unanswered = new RegExp(`^A ferdig ${ended.time}«Vannblære» \\d\\d:\\d\\d er ikke lagret\\. Fødselen er ferdig ${ended.time}\\.Forkast$`)
  await page.route(calls, hold)

  await test.step('the line comes at once, with the step as not saved', async () => {
    await tapThenList('Vannblære, A')
    await expect(row(page, 'A')).toHaveText(unanswered)
    await expect(row(page, 'A')).toBeFocused()
    expect(held, 'the page does not ask twice').toHaveLength(1)
  })

  await test.step('it stays when nothing more gets through, and has the reason at the next list', async () => {
    await page.route(calls, gone)
    await held[0].abort()
    await expect(page.getByText('Ingen kontakt siden')).toBeVisible()
    await settle(page)
    await expect(row(page, 'A')).toHaveText(unanswered)
    await page.unroute(calls, gone)
    await page.unroute(calls, hold)
    await showAgain(page)
    await expect(row(page, 'A')).toHaveText(new RegExp(`^A ferdig ${ended.time}«Vannblære» \\d\\d:\\d\\d er ikke lagret\\. Fødselen er ferdig ${ended.time}\\.Forkast$`))
    await onlyDiscard(page, 'A')
  })

  await test.step('a «Ferdig» on its way is the line without a message', async () => {
    held = []
    const endedB = await tap(other, 'Ferdig, B', 1)
    await page.route(calls, hold)
    await tapThenList('Ferdig, B')
    await expect(row(page, 'B')).toHaveText(`B ferdig ${endedB.time}`)
    await held[0].continue()
    await expect(row(page, 'B')).toHaveText(`B ferdig ${endedB.time}`)
    await expect(names(page)).toHaveText(['C'])
  })
})

test('a step that was saved, but whose answer comes after the list, leaves its «ferdig» line with the time', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4150, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  for (const [name, step] of [['A', 'Vannblære'], ['B', 'Lam født']]) {
    await test.step(step, async () => {
      let answer = () => {}
      const mayAnswer = new Promise<void>((resolve) => (answer = resolve))
      let posts = 0
      const late = async (route: Route) => {
        if (route.request().method() !== 'POST' || posts++) return route.continue()
        const response = await route.fetch()
        await mayAnswer
        await route.fulfill({ response })
      }
      await page.route(calls, late)
      await settle(page)
      const saved = page.waitForRequest((request) => request.method() === 'POST')
      await button(page, `${step}, ${name}`).tap()
      await saved
      await expect(async () => {
        await showAgain(other)
        await expect(row(other, name)).toContainText(step === 'Vannblære' ? 'siden vannblære' : '1 lam', { timeout: 100 })
      }).toPass()
      const ended = await tap(other, `Ferdig, ${name}`)
      await showAgain(page)
      await expect(row(page, name)).toHaveText(new RegExp(`^${name} ferdig ${ended.time}«${step}» \\d\\d:\\d\\d er ikke lagret\\. Fødselen er ferdig ${ended.time}\\.Forkast$`))
      answer()
      await expect(row(page, name)).toHaveText(`${name} ferdig ${ended.time}`)
      await expect(row(page, name)).toBeFocused()
      expect(posts, 'only the tap').toBe(1)
      await page.unroute(calls, late)
    })
  }
})

test('a list that comes while another step fails gets the reason too', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4147, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  await page.route(calls, gone)
  const waterBag = await tap(page, 'Vannblære, A', 2)
  const ended = await tap(other, 'Ferdig, A', 1)
  await page.unroute(calls, gone)
  let posts = 0
  await page.route(calls, (route) => (route.request().method() === 'POST' && ++posts <= 2 ? route.abort() : route.continue()))
  await tap(page, 'Ferdig, B')
  await expect(row(page, 'B')).toContainText('er ikke lagret. Klokka går fortsatt fra')
  await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}«Vannblære» ${waterBag.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
  expect(posts, 'two tries for B, and the question about A').toBe(3)
})

test('a «Lam født» that waited for contact says why it was refused, but not one that had been saved', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4148, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  await page.route(calls, loseAnswer)
  await tap(page, 'Lam født, A', 3)
  await page.unroute(calls, loseAnswer)
  await page.route(calls, gone)
  const lamb = await tap(page, 'Lam født, B', 2)
  await settle(page)
  await button(page, 'Lam født, B').tap() // one more lamb
  await expect(row(page, 'B').locator('.lv-unsaved p')).toContainText(' og «Lam født»')
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  await showAgain(other)
  const ended = await tap(other, 'Ferdig, A')
  const endedB = await tap(other, 'Ferdig, B')
  await page.unroute(calls, gone)
  await showAgain(page)

  await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}`)
  await expect(row(page, 'B')).toHaveText(new RegExp(`^B ferdig ${endedB.time}«Lam født» ${lamb.time} og «Lam født» \\d\\d:\\d\\d er ikke lagret\\. Fødselen er ferdig ${endedB.time}\\.Forkast$`))
  await onlyDiscard(page, 'B')
})
