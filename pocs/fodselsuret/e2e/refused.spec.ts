import { type Browser, expect, type Page, type Request, type Route } from '@playwright/test'
import { openFarm, test } from './serve'

// What the farmer sees when the other phone was first and the server refuses the tap.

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

/** Each POST waits until the test says how it goes. The list gets through until it is lost. */
async function holdTries(page: Page) {
  const tries: Route[] = []
  const held = {
    isListLost: false,
    next: async () => {
      await expect.poll(() => tries.length, 'a try is on its way').toBe(1)
      return tries.pop()!
    },
  }
  await page.route(calls, (route) => {
    if (route.request().method() === 'POST') return void tries.push(route)
    return held.isListLost ? route.abort() : route.continue()
  })
  return held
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

test('a refused step never leaves the screen when only the list gets through, and has the time as soon as an answer gives it', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4134, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  const onlyList = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())

  await test.step('refused before the other phone ended the lambing', async () => {
    await tap(other, 'Vannblære, A', 2)
    const early = await tap(page, 'Ferdig, A', 5)
    const ended = await tap(other, 'Ferdig, A')
    await page.route(calls, onlyList)
    await button(page, 'Forkast, A').focus()
    await showAgain(page)
    await expect(row(page, 'A')).toHaveText(`A ferdig«Ferdig» ${early.time} er ikke lagret. Fødselen er ferdig.Forkast`)
    await expect(row(page, 'A')).toBeFocused()
    await page.unroute(calls, onlyList)
    await showAgain(page)
    await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}«Ferdig» ${early.time} er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast`)
  })

  await test.step('tapped after the other phone ended it', async () => {
    const ended = await tap(other, 'Ferdig, B', 1)
    await page.route(calls, onlyList)
    const late = await tap(page, 'Vannblære, B')
    await expect(row(page, 'B')).toHaveText(`B ferdig«Vannblære» ${late.time} er ikke lagret. Fødselen er ferdig.Forkast`)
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
})

test('a lambing stays on the screen while a step on it is on its way, also when the list lacks it', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4144, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  const tries = await holdTries(page)

  await test.step('the first try: as it was, with the focus, and then the reason', async () => {
    const ended = await tap(other, 'Ferdig, A', 1)
    await settle(page)
    await button(page, 'Vannblære, A').tap()
    await button(page, 'Vannblære, A').focus()
    const first = await tries.next()
    await showAgain(page)
    await expect(names(page)).toHaveText(['A', 'B', 'C'])
    await expect(button(page, 'Vannblære, A')).toBeFocused()
    await first.continue()
    await expect(row(page, 'A')).toHaveText(new RegExp(`^A ferdig ${ended.time}«Vannblære» .* er ikke lagret. Fødselen er ferdig ${ended.time}.Forkast$`))
    await expect(row(page, 'A')).toBeFocused()
    await expect(names(page)).toHaveText(['B', 'C'])
  })

  await test.step('the second try: the message stays too, and the reason comes when nothing more is answered', async () => {
    await tap(other, 'Ferdig, B', 1)
    await settle(page)
    await button(page, 'Vannblære, B').tap()
    await (await tries.next()).abort()
    const second = await tries.next()
    await showAgain(page)
    await expect(names(page)).toHaveText(['B', 'C'])
    await expect(row(page, 'B').locator('.lv-unsaved')).toContainText('er ikke lagret. Klokka går fortsatt fra')
    tries.isListLost = true
    await second.abort()
    await expect(row(page, 'B')).toHaveText(/^B ferdig«Vannblære» .* er ikke lagret. Fødselen er ferdig.Forkast$/)
    await expect(names(page)).toHaveText(['C'])
    tries.isListLost = false
  })

  await test.step('a «Ferdig»: its line comes with the answer', async () => {
    await (await tries.next()).continue() // the end of the last step asked for B's time
    const ended = await tap(other, 'Ferdig, C', 1)
    await settle(page)
    await button(page, 'Ferdig, C').tap()
    const first = await tries.next()
    await showAgain(page)
    await expect(names(page)).toHaveText(['C'])
    await first.continue()
    await expect(row(page, 'C')).toHaveText(`C ferdig ${ended.time}`)
    await expect(row(page, 'C')).toBeFocused()
    await expect(names(page)).toHaveCount(0)
  })
})

test('a step is saved, and then the other phone ends its lambing before the answer comes: its line takes its place', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4145, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  const tries = await holdTries(page)
  /** The server saves the step that is on its way, and the other phone ends the lambing before we hear of it. */
  const savedThenEnded = async (name: string) => {
    const route = await tries.next()
    const response = await route.fetch()
    await showAgain(other)
    const { time } = await tap(other, `Ferdig, ${name}`)
    await showAgain(page)
    return { time, answer: () => route.fulfill({ response }) }
  }

  await test.step('one step: the line has the focus, and no time until an answer says when', async () => {
    await settle(page)
    await button(page, 'Vannblære, A').tap()
    await button(page, 'Vannblære, A').focus()
    const { answer } = await savedThenEnded('A')
    await expect(names(page)).toHaveText(['A', 'B'])
    await answer()
    await expect(row(page, 'A')).toHaveText('A ferdig')
    await expect(row(page, 'A')).toBeFocused()
    await expect(names(page)).toHaveText(['B'])
  })

  await test.step('two steps: the line is there while the second is on its way', async () => {
    await settle(page)
    await button(page, 'Vannblære, B').tap()
    await (await tries.next()).abort()
    await (await tries.next()).abort()
    await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
    await settle(page)
    await button(page, 'Ferdig, B').tap()
    const { time, answer } = await savedThenEnded('B')
    await answer()
    const second = await tries.next()
    await expect(row(page, 'B')).toHaveText('B ferdig')
    await second.continue()
    await expect(row(page, 'B')).toHaveText(`B ferdig ${time}`)
    await expect(row(page, 'B')).toBeFocused()
  })
})

test('a «Ferdig» without an answer on a lambing the other phone ended', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4146, { SEED: 'A:50,B:40,C:30' })).url, ['A', 'B', 'C'])
  const tries = await holdTries(page)
  const tapEnded = async (name: string) => {
    const ended = await tap(other, `Ferdig, ${name}`, 1)
    await settle(page)
    await button(page, `Ferdig, ${name}`).tap()
    await button(page, `Ferdig, ${name}`).focus()
    return ended
  }

  await test.step('the line that comes while a try hangs has the focus, and nothing to try again', async () => {
    const ended = await tapEnded('A')
    await (await tries.next()).abort()
    const second = await tries.next()
    await showAgain(page)
    await (await tries.next()).continue() // the question about the time
    await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}`)
    await expect(row(page, 'A')).toBeFocused()
    await second.continue()
    await expect(button(page, 'Fødsel i gang')).toHaveAttribute('aria-disabled', 'false')
    await expect(row(page, 'A')).toHaveText(`A ferdig ${ended.time}`)
  })

  await test.step('when it leaves, the taps pause, so none lands on the lambing that moves up', async () => {
    await tapEnded('B')
    await (await tries.next()).abort()
    await (await tries.next()).abort()
    const third = await tries.next()
    await settle(page)
    const posts: string[] = []
    page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
    await page.evaluate(() => {
      const early = () => {
        if (document.querySelector('[aria-label="Ferdig, B"]')) return void requestAnimationFrame(early)
        document.querySelector<HTMLElement>('[aria-label="Lam født, C"]')!.click()
      }
      early()
    })
    await third.abort()
    await expect(names(page)).toHaveText(['C'])
    await settle(page)
    expect(posts, 'nothing is logged on C').toEqual([])
  })

  await test.step('after two tries and a list without an answer it is not asked for a third time', async () => {
    await tapEnded('C')
    const first = await tries.next()
    await showAgain(page)
    tries.isListLost = true
    await first.abort()
    await (await tries.next()).abort()
    await expect(button(page, 'Fødsel i gang')).toHaveAttribute('aria-disabled', 'false')
  })
})

test('a lambing that waits for its step keeps the clock of the newest list that had it', async ({ page, browser, serve }) => {
  const other = await twoPhones(page, browser, (await serve(4147, { SEED: 'A:50,B:40' })).url, ['A', 'B'])
  const tries = await holdTries(page)
  await settle(page)
  await button(page, 'Vannblære, A').tap()
  await tries.next()
  await tap(other, 'Lam født, A')
  await showAgain(page)
  await expect(row(page, 'A')).toContainText('igjen til 1 time')
  await tap(other, 'Ferdig, A')
  await showAgain(page)
  await expect(row(page, 'A')).toContainText('igjen til 1 time')
  await expect(row(page, 'A')).toContainText('1 lam')
})
