import { expect, type Locator, type Page, type Request, type Response, type Route } from '@playwright/test'
import { asksFor, CODE, expectAccessible, expectGoodPage, test, type Barn } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const NOW = '2027-04-07T01:12:20Z' // 03:12:20 in Norway
const lamb = (page: Page) => page.getByRole('button', { name: 'Lam født nå' })
const helped = (page: Page) => page.getByRole('button', { name: 'Måtte hjelpe' })
const bar = (page: Page) => page.getByRole('status').last()
const angre = (page: Page) => bar(page).getByRole('button', { name: 'Angre' })
const again = (page: Page) => bar(page).getByRole('button', { name: 'Prøv igjen' })
const inTime = { timeout: 12_000 }
/** The first mark of a test also starts the database, which can take seconds. */
const expectStored = (page: Page) => expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible(inTime)

/** What the server answers to each save, as the database holds it. */
function savesOf(page: Page) {
  const saves: Promise<Record<string, any>>[] = []
  page.on('response', (answer) => answer.request().method() === 'POST' && saves.push(markIn(answer).catch(() => ({})))) // the last answer can come when the test is over
  return async () => (await Promise.all(saves)).filter(({ id }) => id) // not what took a mark back
}
async function markIn(answer: Pick<Response, 'text'>): Promise<Record<string, any>> {
  const sent = (await answer.text()).match(/"k":(\["id".*?\]),"v":(\[.*?\])\}/)
  if (!sent) return {}
  const values = JSON.parse(sent[2]) as { s: unknown }[]
  return Object.fromEntries((JSON.parse(sent[1]) as string[]).map((name, i) => [name, values[i].s]))
}
/** Does this to the saves alone: the page's questions are GETs. */
const onSave = (page: Page, act: (route: Route) => Promise<unknown> | void) =>
  page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? act(route) : route.continue()))
/** Every POST the page sends from now on: the saves, and what takes a mark back. */
function sentOf(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => request.method() === 'POST' && sent.push(request))
  return sent
}
/** Sends a save once more, and gives the mark the database then holds: the same id when it was still there, a new one when it was gone. */
async function resend(page: Page, save: Request) {
  const text = await page.evaluate(async ([url, headers, body]) => (await fetch(url, { method: 'POST', headers, body })).text(), [save.url(), save.headers(), save.postData()!] as const)
  return markIn({ text: async () => text })
}
/** The phone's clock goes on this far. */
const later = (page: Page, ms: number) => page.evaluate((ms) => { const right = Date.now; Date.now = () => right() + ms }, ms)
const open = async (page: Page, url: string) => {
  await page.goto(url)
  await expect(page.getByText('Venter på det første bildet')).toBeVisible()
}

test('one tap stores one mark at the time of the tap by the receiver’s clock, and a new tap within 60 seconds is the same one', async ({ page, barn }) => {
  barn.setClock(NOW)
  const saves = savesOf(page)
  await open(page, barn.url)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await onSave(page, async (route) => {
    await held
    await route.continue()
  })
  await lamb(page).dblclick()
  await expect(bar(page)).toHaveText('Lam født 03:12Lagrer')
  await expect(bar(page).getByRole('img')).toHaveCount(0)
  const words = bar(page).getByText('Lam født')
  const place = await words.boundingBox()
  await expectGoodPage(page)
  answer()
  await expectStored(page)
  await expect(bar(page)).toHaveText('Lam født 03:12Angre')
  expect(await words.boundingBox(), 'the words have not moved').toMatchObject({ x: place!.x, y: place!.y })
  await expectGoodPage(page)

  await helped(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 03:12Angre')
  await expectStored(page)
  await later(page, 50_000)
  await lamb(page).tap()
  await expect(bar(page), 'the first time').toHaveText('Lam født 03:12Angre')
  const both = await saves()
  expect(both).toMatchObject([{ id: 1, camera: 'cam-1', kind: 'lamb' }, { camera: 'cam-1', kind: 'helped' }])
  for (const { at } of both) expect(Math.abs(at - Date.parse(NOW))).toBeLessThan(15_000)

  await later(page, 11_000)
  await lamb(page).tap()
  await expect.poll(async () => (await saves()).length, 'after 60 seconds it is a new one').toBe(3)
  expect((await saves())[2].id).not.toBe(both[0].id)
})

for (const button of [lamb, helped]) {
  test(`with the script held back 3 seconds ${button === lamb ? '«Lam født nå»' : '«Måtte hjelpe»'} never looks ready before a tap on it is stored`, async ({ page, barn }) => {
    await page.route('**/assets/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3_000))
      await route.continue()
    })
    await page.goto(barn.url, { waitUntil: 'commit' })
    await expect(button(page)).toHaveCSS('color', 'rgb(170, 179, 170)')
    await expect(button(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(button(page)).toHaveCSS('background-image', 'none')
    await expect(button(page)).toHaveCSS('box-shadow', 'none')
    await expect(button(page)).toHaveAttribute('aria-disabled', 'true')
    await expectGoodPage(page)
    // Taps in the first frame where it looks any different.
    await button(page).evaluate(async (button) => {
      while (getComputedStyle(button).color === 'rgb(170, 179, 170)') await new Promise(requestAnimationFrame)
      ;(button as HTMLElement).click()
    })
    await expectStored(page)
  })
}

test('a mark that is refused or gets no answer in 10 seconds says so, and a new tap sends the same one', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.setClock(NOW)
  await open(page, barn.url)
  let first: Record<string, any> = {}
  await onSave(page, async (route) => void (first = await markIn(await route.fetch()))) // stored, but the phone never hears it
  const tapped = Date.now()
  await lamb(page).tap()
  await expect(bar(page)).toHaveText('Lam født 03:12 er ikke lagret.', inTime)
  expect(Date.now() - tapped).toBeGreaterThan(9_500)
  await expect(bar(page).locator('.lv-undo')).toHaveCSS('border-style', 'dashed')
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  await onSave(page, (route) => route.abort())
  await helped(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 03:12 er ikke lagret.')
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  await later(page, 35_000) // with the 10 seconds above to 03:13, and still within 60 seconds of the first tap
  const saves = savesOf(page)
  await lamb(page).tap()
  await expectStored(page)
  await expect(bar(page)).toHaveText('Lam født 03:12Angre')
  expect(await saves(), 'the mark that is there').toEqual([first])
})

for (const [end, said] of [['stored', /^Lam født \d\d:\d\dAngre$/], ['refused', /^Lam født \d\d:\d\d er ikke lagret\.$/]] as const) {
  test(`a new tap after a visit to «Natta», while the mark is still on its way, hears that it is ${end}`, async ({ page, barn }) => {
    await open(page, barn.url)
    let sent = 0
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await onSave(page, async (route) => {
      sent++
      await held
      await (end === 'stored' ? route.continue() : route.abort())
    })
    await lamb(page).tap()
    await page.getByRole('link', { name: 'Se natta' }).tap()
    await expect(page.getByRole('heading', { name: 'Natta', exact: true })).toBeVisible()
    await page.goBack()
    await lamb(page).tap()
    await expect(bar(page)).toHaveText(/^Lam født \d\d:\d\dLagrer$/)
    answer()
    await expect(bar(page)).toHaveText(said)
    expect(sent).toBe(1)
  })
}

test('«Angre» takes the stored mark back: the bar goes, nothing moves, and the focus is on the heading', async ({ page, barn }) => {
  barn.setClock(NOW)
  await open(page, barn.url)
  const sent = sentOf(page)
  const saves = savesOf(page)
  await lamb(page).tap()
  await expect(bar(page)).toHaveText('Lam født 03:12Angre')
  await expectGoodPage(page)
  await page.setViewportSize({ width: 390, height: 500 })
  await page.evaluate(() => scrollTo(0, 1e6))
  const places = () => page.locator('.barn a, .lv-dock button').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().y))
  const before = await places()
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await onSave(page, async (route) => {
    await held
    await route.continue()
  })
  await angre(page).dblclick()
  await expect(angre(page)).toHaveAttribute('aria-busy', 'true')
  await page.mouse.move(0, 0)
  await expect(angre(page)).toHaveCSS('background-color', 'rgb(43, 51, 44)') // the `control` tone
  await expectGoodPage(page)
  await page.setViewportSize({ width: 390, height: 500 })
  await page.evaluate(() => scrollTo(0, 1e6))
  answer()
  await expect(bar(page)).toBeEmpty()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  expect(await places()).toEqual(before)
  expect(sent.length, 'one save, and one «Angre» for the two taps').toBe(2)
  await page.unroute('**/_serverFn/**')
  const [{ id }] = await saves()
  expect((await resend(page, sent[0])).id, 'the mark was gone').not.toBe(id)
})

test('the second tap of a double tap on «Angre» does nothing, also when the answer came between them', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto(barn.url)
  await expect(page.getByText('Kameraet sender')).toBeVisible()
  await lamb(page).tap()
  const box = (await angre(page).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const behind = async () => {
    const link = (await page.getByRole('link', { name: 'Tall for 7 dager' }).boundingBox())!
    return link.y + link.height / 2 - y
  }
  await page.evaluate((far) => scrollBy(0, far), await behind())
  expect(Math.abs(await behind()), 'a link lies behind the button').toBeLessThan(2)
  const undone = page.waitForResponse((answer) => answer.request().method() === 'POST')
  await page.touchscreen.tap(x, y)
  await (await undone).finished()
  await page.waitForTimeout(100)
  await page.touchscreen.tap(x, y)
  await expect(bar(page)).toBeEmpty()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  expect(new URL(page.url()).pathname).toBe('/')
})

test('«Angre» refused or without an answer in 10 seconds says so, and «Prøv igjen» takes back that mark alone, also when it is already gone', async ({ page, barn }) => {
  test.setTimeout(60_000)
  barn.setClock(NOW)
  await open(page, barn.url)
  const sent = sentOf(page)
  const saves = savesOf(page)
  await helped(page).tap()
  await expect(angre(page)).toBeVisible()
  await lamb(page).tap()
  await expect(bar(page)).toHaveText('Lam født 03:12Angre')
  const [other, mine] = await saves()

  await onSave(page, (route) => route.abort())
  await angre(page).tap()
  await expect(bar(page)).toHaveText('Lam født 03:12 er ikke angret.Prøv igjen')
  await expect(again(page), 'the focus stays on the button').toBeFocused()
  await expect(bar(page).locator('.lv-undo')).toHaveCSS('border-style', 'dashed')
  await expect(bar(page).getByRole('img')).toHaveCount(0)
  await expectGoodPage(page)

  await page.unroute('**/_serverFn/**')
  await onSave(page, async (route) => void (await route.fetch())) // taken back, but the phone never hears it
  const tapped = Date.now()
  await again(page).tap()
  await expect(again(page)).toHaveAttribute('aria-busy', 'true')
  await expectGoodPage(page)
  await expect(again(page)).toHaveAttribute('aria-busy', 'false', inTime)
  expect(Date.now() - tapped).toBeGreaterThan(9_500)
  await expect(bar(page)).toHaveText('Lam født 03:12 er ikke angret.Prøv igjen')

  await page.unroute('**/_serverFn/**')
  await page.keyboard.press('Enter')
  await expect(bar(page)).toBeEmpty()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
  expect((await resend(page, sent[0])).id, 'the other mark is still there').toBe(other.id)
  expect((await resend(page, sent[1])).id, 'the mark was gone').not.toBe(mine.id)
})

test('«Angre» on a mark that went with the whole database counts as taken back', async ({ page, barn }) => {
  await open(page, barn.url)
  await lamb(page).tap()
  await expect(angre(page)).toBeVisible(inTime)
  await barn.changeCode(CODE) // the same code: the app starts again, without a table
  await angre(page).tap()
  await expect(bar(page)).toBeEmpty(inTime)
  expect(barn.log()).not.toContain('not removed')
})

for (const end of ['goes through', 'is refused'] as const) {
  test(`a tap on the same button while «Angre» is on its way makes a new mark that stays stored when «Angre» ${end}`, async ({ page, barn }) => {
    await open(page, barn.url)
    const sent = sentOf(page)
    const saves = savesOf(page)
    await lamb(page).tap()
    await expect(angre(page)).toBeVisible()
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await onSave(page, async (route) => {
      if (route.request() !== sent[1]) return route.continue()
      await held
      await (end === 'goes through' ? route.continue() : route.abort())
    })
    await angre(page).tap()
    await lamb(page).tap()
    await expect(angre(page)).toHaveAttribute('aria-busy', 'false')
    expect(sent.length).toBe(3)
    const undone = sent[1].response()
    answer()
    if (end === 'goes through') {
      await (await undone)!.finished()
      await page.waitForTimeout(700) // the answer is held back for up to 600 ms
      await expect(bar(page), 'the bar is the new mark’s').toHaveText(/^Lam født \d\d:\d\dAngre$/)
    } else {
      await expect(bar(page)).toHaveText(/er ikke angret\.Prøv igjen$/)
      await again(page).tap()
      await expect(bar(page)).toBeEmpty()
    }
    const [first, second] = await saves()
    expect(second.id).not.toBe(first.id)
    expect((await resend(page, sent[2])).id, 'the new mark is still there').toBe(second.id)
    if (end === 'is refused') return
    await angre(page).tap()
    await expect(bar(page)).toBeEmpty()
    const before = sent.length
    await lamb(page).tap() // right after
    await expect(angre(page)).toBeVisible()
    const third = (await saves()).at(-1)!
    expect(third.id).not.toBe(second.id)
    expect((await resend(page, sent[before])).id).toBe(third.id)
  })
}

test('a tap on the other button while «Angre» is on its way keeps the bar when «Angre» goes through', async ({ page, barn }) => {
  await open(page, barn.url)
  const sent = sentOf(page)
  const saves = savesOf(page)
  await lamb(page).tap()
  await expect(angre(page)).toBeVisible()
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await onSave(page, async (route) => {
    if (route.request() === sent[1]) await held
    await route.continue()
  })
  await angre(page).tap()
  await helped(page).tap()
  await expect(bar(page)).toHaveText(/^Måtte hjelpe \d\d:\d\dAngre$/)
  const undone = sent[1].response()
  answer()
  await (await undone)!.finished()
  await page.waitForTimeout(700) // the answer is held back for up to 600 ms
  await expect(bar(page)).toHaveText(/^Måtte hjelpe \d\d:\d\dAngre$/)
  const [first, second] = await saves()
  expect((await resend(page, sent[2])).id, 'the new mark is still there').toBe(second.id)
  expect((await resend(page, sent[0])).id, 'the first mark was gone').not.toBe(first.id)
})

test('in a browser that does not focus a tapped button, as Safari, the focus still ends on the heading', async ({ page, barn }) => {
  await open(page, barn.url)
  await lamb(page).tap()
  await angre(page).evaluate((button) => button.addEventListener('mousedown', (event) => event.preventDefault()))
  await angre(page).tap()
  await expect(bar(page)).toBeEmpty()
  await expect(page.getByRole('heading', { name: 'Fjøset' })).toBeFocused()
})

test('back from «Natta» a tap has the receiver’s time before the receiver has answered again', async ({ page, barn }) => {
  barn.setClock(NOW)
  await open(page, barn.url)
  await page.getByRole('link', { name: 'Se natta' }).tap()
  await expect(page.getByRole('heading', { name: 'Natta', exact: true })).toBeVisible()
  await page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? route.continue() : undefined)) // no answer
  await page.goBack()
  const saves = savesOf(page)
  await lamb(page).tap()
  await expectStored(page)
  expect(Math.abs((await saves())[0].at - Date.parse(NOW))).toBeLessThan(15_000)
})

for (const where of ['«Fjøset»', 'the ten minutes']) {
  test(`on a small phone, with text at 200 % and on its side, the words of the bar in ${where} stand clear of «Lagrer» and still when it goes`, async ({ page, barn }) => {
    await (where === '«Fjøset»' ? open(page, barn.url) : openTen(page, barn))
    let answer = () => {}
    await onSave(page, async (route) => {
      await new Promise<void>((resolve) => (answer = resolve))
      await route.continue()
    })
    const words = bar(page).locator('p')
    const sizes = [...[180, 195, 250, 251, 280, 319, 320, 332, 339, 340, 351, 360, 390].map((width) => ({ width, height: 844 })), ...[560, 568, 583, 590, 604, 624, 844].map((width) => ({ width, height: 320 }))]
    const places = async () => {
      const at = []
      for (const size of sizes) {
        await page.setViewportSize(size)
        at.push(await words.evaluate((p) => {
          const range = document.createRange()
          range.selectNodeContents(p)
          return Array.from(range.getClientRects(), ({ x, y, right, bottom }) => ({ x, y, right, bottom }))
        }))
      }
      return at
    }
    await helped(page).tap() // the longest words
    await expect(bar(page)).toContainText('Lagrer')
    const before = await places()
    for (const [i, size] of sizes.entries()) {
      await page.setViewportSize(size)
      const lagrer = (await bar(page).getByText('Lagrer').boundingBox())!
      for (const line of before[i]) expect(line.right + 4 <= lagrer.x || line.bottom <= lagrer.y + 1, `clear of «Lagrer» at ${size.width} px`).toBe(true)
    }
    answer()
    await expectStored(page)
    const after = await places()
    for (const [i, { width }] of sizes.entries()) expect(after[i], `still at ${width} px`).toEqual(before[i])
  })
}

test('«Måtte hjelpe» with its icon is on one line from 351 px', async ({ page, barn }) => {
  await open(page, barn.url)
  for (const width of [351, 360]) {
    await page.setViewportSize({ width, height: 844 })
    const lines = await helped(page).evaluate((button) => {
      const range = document.createRange()
      range.selectNodeContents(button.lastChild!)
      return range.getClientRects().length
    })
    expect(lines, `at ${width} px`).toBe(1)
  }
})

test('the server takes only the two kinds and a real time, and the camera from its own settings', async ({ page, barn }) => {
  await open(page, barn.url)
  const send = async (change: (body: string) => string) => {
    await onSave(page, (route) => route.continue({ postData: change(route.request().postData()!) }))
    await helped(page).tap()
    await expect(bar(page)).toHaveText(/Angre$|lagret\.$/)
    await page.unroute('**/_serverFn/**')
  }
  await send((body) => body.replace('"helped"', '"other"'))
  await expect(bar(page)).toContainText('er ikke lagret.')
  await send((body) => body.replace(/\d{13}/, '1e300'))
  await expect(bar(page)).toContainText('er ikke lagret.')
  const saves = savesOf(page)
  await send((body) => body.replace('["kind","at"],"v":[', '["camera","kind","at"],"v":[{"t":1,"s":"cam-9"},'))
  await expectStored(page)
  expect(await saves()).toMatchObject([{ id: 1, camera: 'cam-1', kind: 'helped' }])
})

test('the server takes back a mark by a real id only', async ({ page, barn }) => {
  await open(page, barn.url)
  const sent = sentOf(page)
  const saves = savesOf(page)
  await helped(page).tap()
  await expect(angre(page)).toBeVisible()
  const [{ id }] = await saves()
  for (const wrong of [{ t: 0, s: 0 }, { t: 0, s: 1.5 }, { t: 0, s: 2 ** 31 }, { t: 1, s: '1 or 1=1' }]) {
    const answer = page.waitForResponse((answer) => answer.request().method() === 'POST')
    await onSave(page, (route) => {
      const body = route.request().postData()!
      const changed = body.replace(`{"t":0,"s":${id}}`, JSON.stringify(wrong))
      expect(changed, 'the id is changed').not.toBe(body)
      return route.continue({ postData: changed })
    })
    await bar(page).getByRole('button').tap()
    expect(await (await answer).text()).toContain('Not a mark')
    await expect(again(page)).toHaveAttribute('aria-busy', 'false')
    await page.unroute('**/_serverFn/**')
  }
  expect((await resend(page, sent[0])).id, 'the mark is still there').toBe(id)
  await saves() // every answer is read before the page closes
})

for (const [what, databaseUrl, why] of [
  ['missing', '', 'DATABASE_URL must be set'],
  ['malformed', 'postgres://bruker:hemmelig@base.example:port/marks', 'DATABASE_URL must be set'],
  ['mistyped, which the driver refuses', 'postgres://bruker:hemmelig@10.0.0.300/marks', 'DATABASE_URL must be set'],
  ['out of reach', 'postgres://bruker:hemmelig@base.invalid/marks', 'Error connecting to database ENOTFOUND'],
  ['an address the driver can’t ask', 'postgres://bruker:hemmelig@10.0.0.9/marks', 'Error connecting to database'],
]) {
  test.describe(`DATABASE_URL ${what}`, () => {
    test.use({ databaseUrl })
    test('only the marks fail, the log says why without the address, and «Fjøset» never asks the database', async ({ page, barn }) => {
      await barn.upload(page, '#345')
      const asked = asksFor(page, '/_serverFn/')
      await page.goto(barn.url)
      await expect(page.getByText('Kameraet sender')).toBeVisible()
      await expect.poll(() => asked.length, inTime).toBeGreaterThan(1)
      expect(barn.log()).not.toMatch(/DATABASE_URL|not stored/)

      await lamb(page).tap()
      await expect(bar(page)).toHaveText(/^Lam født \d\d:\d\d er ikke lagret\.$/, inTime)
      expect(barn.log()).toContain(`The mark is not stored: ${why}`)
      await page.getByRole('link', { name: 'Merkinger' }).tap()
      await expect(page.getByText('Får ikke kontakt med Lammevakt')).toBeVisible()
      expect(barn.log()).toContain(`The marks are not read: ${why}`)
      await page.goBack()
      expect(barn.log()).not.toMatch(/hemmelig|base\.|\.invalid|\.example|0\.0\.(300|9)/)
      await expect(page.getByText('Kameraet sender')).toBeVisible()
      await page.getByRole('link', { name: 'Se natta' }).tap()
      await expect(page.getByText('Siste døgn til')).toBeVisible()
      await page.goBack()
      await page.getByRole('link', { name: 'Tall for 7 dager' }).tap()
      await expect(page.getByRole('heading', { name: 'Tall for 7 dager' })).toBeVisible()
      await expect(page.getByText('Får ikke kontakt')).toHaveCount(0)
    })
  })
}

test('no button moves with the bar, nothing ends under it or the buttons, and the keyboard reaches them last', async ({ page, barn }) => {
  await open(page, barn.url)
  await onSave(page, (route) => route.abort())
  const boxOf = async (name: string) => (await page.getByRole('link', { name }).or(page.getByRole('button', { name })).boundingBox())!
  const places = () => Promise.all(['Se natta', 'Merkinger', 'Tall for 7 dager', 'Måtte hjelpe', 'Lam født nå'].map(boxOf))
  const sizes = [[195, 422], [320, 568], [390, 664], [390, 844], [1440, 900]]
  const before = []
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    before.push(await places())
    const [, , , left, right] = before.at(-1)!
    expect([left.height, right.height]).toEqual([56, 56])
    expect(height - right.y - right.height).toBe(12)
    expect(right.x - left.x - left.width).toBeCloseTo(8)
    expect(right.width / left.width).toBeCloseTo(1.15)
    await expect(page.locator('.lv-dock svg').first()).toBeVisible({ visible: width > 350 })
  }
  await helped(page).tap() // the longest words
  await expect(bar(page)).toContainText('er ikke lagret.')
  for (const [i, [width, height]] of sizes.entries()) {
    await page.setViewportSize({ width, height })
    expect(await places(), `${width} px`).toEqual(before[i])
    const said = (await page.locator('.lv-undo').boundingBox())!
    expect(said.height).toBeGreaterThanOrEqual(56)
    expect(said.y + said.height).toBeCloseTo(height - 80)

    // Every stop on the way with the keyboard, on a page that has to scroll.
    await page.getByRole('heading', { name: 'Fjøset' }).focus()
    const stops: string[] = []
    for (const name of ['Se natta', 'Merkinger', 'Koble til kamera', 'Tall for 7 dager', 'Måtte hjelpe', 'Lam født nå']) {
      await page.keyboard.press('Tab')
      stops.push(await page.evaluate(() => document.activeElement!.textContent!))
      if (stops.length <= 4) {
        const box = await boxOf(name)
        expect(box.y + box.height, `${name} at ${width} px`).toBeLessThanOrEqual(said.y)
      }
    }
    expect(stops).toEqual(['Se natta', 'Merkinger', 'Koble til kamera', 'Tall for 7 dager', 'Måtte hjelpe', 'Lam født nå'])
    await page.evaluate(() => scrollTo(0, 1e6))
    const end = await boxOf('Tall for 7 dager')
    expect(end.y + end.height, `the end of the page at ${width} px`).toBeLessThanOrEqual(said.y)
    await page.evaluate(() => scrollTo(0, 0))
  }
  await page.unroute('**/_serverFn/**')
  await page.keyboard.press('Enter')
  await expect(bar(page)).toHaveText(/^Lam født \d\d:\d\dAngre$/)
})

test('«Angre» and «Prøv igjen» are 48 px high and reached with the keyboard, and nothing ends under the bar with them', async ({ page, barn }) => {
  await open(page, barn.url)
  await helped(page).tap() // the longest words
  await expect(angre(page)).toBeVisible()
  await onSave(page, (route) => route.abort())
  for (const button of [angre(page), again(page)]) {
    for (const [width, height] of [[195, 422], [251, 568], [319, 568], [320, 568], [390, 664], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48)
      const said = (await page.locator('.lv-undo').boundingBox())!
      expect(said.y + said.height).toBeCloseTo(height - 80)
      await page.evaluate(() => scrollTo(0, 1e6))
      const end = (await page.getByRole('link', { name: 'Tall for 7 dager' }).boundingBox())!
      expect(end.y + end.height, `the end of the page at ${width} px`).toBeLessThanOrEqual(said.y)
    }
    await page.getByRole('link', { name: 'Tall for 7 dager' }).focus()
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(again(page)).toHaveAttribute('aria-busy', 'false')
  }
})

const born = (page: Page) => page.getByRole('button', { name: 'Lam født' })
const next = (page: Page) => page.getByRole('button', { name: 'Neste' })
/** To the nearest pixel. */
const boxes = (all: Locator) => all.evaluateAll((all) => all.map((one) => {
  const { x, y, right, bottom } = one.getBoundingClientRect()
  return { x: Math.round(x), y: Math.round(y), right: Math.round(right), bottom: Math.round(bottom) }
}))
/** Five pictures from 02:24:01.250, 15 seconds apart, with the ten minutes open on the first. */
const FIRST = Date.parse('2027-04-07T00:24:01.250Z')
async function openTen(page: Page, barn: Barn) {
  barn.setClock(NOW)
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#345'), [0, 1, 2, 3, 4].map((i) => FIRST + i * 15_000))
  await page.goto(`${barn.url}natta/2027-04-07T00:20Z`)
  await expect(page.getByRole('status').first()).toHaveText('Bilde 1 av 5')
}

test('in the ten minutes a tap marks exactly the time of the picture, once for each button and picture, also after a reload', async ({ page, barn }) => {
  await openTen(page, barn)
  const saves = savesOf(page)
  await next(page).tap()
  await expect(born(page)).toHaveText('Lam født 02:24:16')
  await expect(helped(page)).toHaveText('Måtte hjelpe 02:24:16')
  await expect(page.locator('.lv-dock svg')).toHaveCount(0)
  await born(page).dblclick()
  await expectStored(page)
  await expect(bar(page)).toHaveText('Lam født 02:24:16Angre')
  await expectGoodPage(page)
  await later(page, 120_000) // the same picture is the same mark however long after
  await born(page).tap()
  await helped(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 02:24:16Angre')
  await expectStored(page)
  await next(page).tap()
  await expect(bar(page), 'it tells about the mark, not the picture').toHaveText('Måtte hjelpe 02:24:16Angre')
  await born(page).tap() // at once, though the last one was seconds ago
  await expect(bar(page)).toHaveText('Lam født 02:24:31Angre')
  await expectStored(page)
  const three = await saves()
  expect(three).toMatchObject([{ kind: 'lamb', at: FIRST + 15_000 }, { kind: 'helped', at: FIRST + 15_000 }, { kind: 'lamb', at: FIRST + 30_000 }])

  await page.reload()
  await next(page).tap()
  await born(page).tap()
  await expectStored(page)
  expect((await saves())[3], 'the mark that is there').toEqual(three[0])
})

test('in the ten minutes «Angre» takes back the picture’s mark, and the same button makes a new one', async ({ page, barn }) => {
  await openTen(page, barn)
  const saves = savesOf(page)
  await born(page).tap()
  await expectStored(page)
  await angre(page).tap()
  await expect(bar(page)).toBeEmpty()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await born(page).tap()
  await expectStored(page)
  const [first, second] = await saves()
  expect(second.at).toBe(first.at)
  expect(second.id).not.toBe(first.id)
})

for (const end of ['goes through after the new mark is stored', 'is refused'] as const) {
  test(`in the ten minutes the same button while «Angre» is on its way makes a new mark at once, which stays stored and in the bar when «Angre» ${end}`, async ({ page, barn }) => {
    await openTen(page, barn)
    const sent = sentOf(page)
    const saves = savesOf(page)
    await born(page).tap()
    await expectStored(page)
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await onSave(page, async (route) => {
      if (route.request() !== sent[1]) return route.continue()
      await held
      await (end === 'is refused' ? route.abort() : route.continue())
    })
    await angre(page).tap()
    await born(page).tap()
    await expectStored(page)
    const over = end === 'is refused' ? page.waitForEvent('requestfailed') : page.waitForEvent('requestfinished', (request) => request === sent[1])
    answer()
    await over
    await page.waitForTimeout(700) // the answer is held back for up to 600 ms
    await expect(bar(page)).toHaveText('Lam født 02:24:01Angre')
    await born(page).tap()
    await expectStored(page)
    expect(sent.length, 'the last tap is the same mark').toBe(3)
    const [first, second] = await saves()
    expect(second.at).toBe(first.at)
    expect(second.id).not.toBe(first.id)
    // Without what makes a new mark of it, the save gives the row that is there.
    await page.unroute('**/_serverFn/**')
    expect((await resend(page, sent[0])).id, 'the new mark is still there').toBe(second.id)
    await angre(page).tap()
    await expect(bar(page)).toBeEmpty()
    expect((await resend(page, sent[0])).id, 'and can be taken back').not.toBe(second.id)
  })
}

test('in the ten minutes a new mark after «Angre» is one mark, also when a first try that got no answer is stored late', async ({ page, barn }) => {
  await openTen(page, barn)
  const sent = sentOf(page)
  const saves = savesOf(page)
  await born(page).tap()
  await expectStored(page)
  await angre(page).tap()
  await expect(bar(page)).toBeEmpty()
  await onSave(page, (route) => route.abort())
  await born(page).tap()
  await expect(bar(page)).toHaveText('Lam født 02:24:01 er ikke lagret.')
  await page.unroute('**/_serverFn/**')
  await born(page).tap()
  await expectStored(page)
  const [first, second] = await saves()
  expect(second.id).not.toBe(first.id)
  expect((await resend(page, sent[2])).id, 'so «Angre» still finds it').toBe(second.id)
})

test('«Merkinger» waits for the mark of a picture that is on its way', async ({ page, barn }) => {
  await openTen(page, barn)
  await helped(page).tap()
  await expectStored(page) // the database has started
  let store = () => {}
  const held = new Promise<void>((resolve) => (store = resolve))
  await onSave(page, async (route) => {
    await held
    await route.continue()
  })
  await born(page).tap()
  await expect(bar(page)).toHaveText('Lam født 02:24:01Lagrer')
  for (const name of ['Natta', 'Fjøset', 'Merkinger']) await page.getByRole('link', { name, exact: true }).tap()
  await expect(page.getByRole('heading', { name: 'Merkinger' })).toBeVisible()
  await page.waitForTimeout(1_000) // time enough for a list without it
  await expect(page.getByRole('status')).toHaveText('Henter merkingene')
  store()
  await expect(page.getByRole('listitem')).toHaveText([/^Lam født 02:24$/, /^Måtte hjelpe 02:24$/])
})

test('the time under the buttons, and the one stored, is the picture asked for while it is on its way and when it can’t be fetched', async ({ page, barn }) => {
  await openTen(page, barn)
  await page.waitForLoadState('networkidle')
  const saves = savesOf(page)
  let fail = () => {}
  const held = new Promise<void>((resolve) => (fail = resolve))
  await page.route('**/bilde/**', async (route) => {
    await held
    await route.fulfill({ status: 502 })
  })
  for (let i = 0; i < 3; i++) await next(page).tap() // the first three are here
  await expect(page.getByText('Henter 02:24:46', { exact: true })).toBeVisible()
  await born(page).tap()
  await expectStored(page)
  await expect(bar(page)).toHaveText('Lam født 02:24:46Angre')
  await expectGoodPage(page)
  fail()
  await expect(page.getByText('Får ikke hentet 02:24:46', { exact: true })).toBeVisible()
  await onSave(page, (route) => route.abort())
  await helped(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 02:24:46 er ikke lagret.')
  await expectGoodPage(page)
  await page.unroute('**/_serverFn/**')
  await helped(page).tap()
  await expectStored(page)
  expect(await saves()).toMatchObject([{ kind: 'lamb', at: FIRST + 45_000 }, { kind: 'helped', at: FIRST + 45_000 }])
})

test('in the ten minutes both buttons look off and store nothing until the script and a picture are here', async ({ page, barn }) => {
  await openTen(page, barn)
  const posts: string[] = []
  page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
  const off = async () => {
    for (const button of [helped(page), born(page)]) {
      await expect(button).toHaveAttribute('aria-disabled', 'true')
      for (const part of [button, button.locator('small')]) await expect(part).toHaveCSS('color', 'rgb(170, 179, 170)')
      await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(button).toHaveCSS('background-image', 'none')
      await button.tap({ force: true })
    }
    await expect(bar(page)).toBeEmpty()
    expect(posts).toEqual([])
  }
  let script = () => {}
  let list = () => {}
  const [scriptHeld, listHeld] = [new Promise<void>((resolve) => (script = resolve)), new Promise<void>((resolve) => (list = resolve))]
  await page.route('**/assets/*.js', (route) => scriptHeld.then(() => route.continue()))
  await page.route('**/_serverFn/**', (route) => listHeld.then(() => route.continue()))
  await page.goto(page.url(), { waitUntil: 'commit' })
  await off()
  const height = (await born(page).boundingBox())!.height
  const asked = page.waitForRequest('**/_serverFn/**')
  script()
  await asked
  await off()
  await expectGoodPage(page)
  list()
  await expect(born(page)).toHaveText('Lam født 02:24:01')
  await expect(born(page)).toHaveAttribute('aria-disabled', 'false')
  expect((await born(page).boundingBox())!.height).toBe(height)

  await page.goto(`${barn.url}natta/2027-04-06T23:00Z`) // none in these
  await expect(page.getByRole('button', { name: 'Til 02:24' })).toBeVisible()
  await off()
})

test('in the ten minutes nothing moves with the bar, and nothing ends under it or the buttons', async ({ page, barn }) => {
  await openTen(page, barn)
  await onSave(page, (route) => route.abort())
  const parts = page.locator('.lv-back, .lv-slider, .steps button, .lv-dock button')
  const sizes = [[180, 422], [195, 422], [250, 540], [251, 540], [320, 568], [390, 844], [1440, 900], [844, 390], [568, 320]]
  const before = []
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    before.push(await boxes(parts))
  }
  await helped(page).tap() // the longest words
  await expect(bar(page)).toContainText('er ikke lagret.')
  for (const [i, [width, height]] of sizes.entries()) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => boxes(parts), `${width} px, when the press is over`).toEqual(before[i])
    for (const { y, bottom } of before[i]) expect(bottom - y).toBeGreaterThanOrEqual(48)
    const top = await page.locator(width === 844 || width === 568 ? '.lv-dock' : '.lv-undo').evaluate((one) => one.getBoundingClientRect().top)
    await page.getByRole('heading', { level: 1 }).focus()
    for (let stop = 0; stop < 3; stop++) { // the slider, «Forrige», which is off, and «Neste»
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => document.activeElement!.getBoundingClientRect().bottom), `stop ${stop} at ${width} px`).toBeLessThanOrEqual(top)
    }
    await page.evaluate(() => scrollTo(0, 1e6))
    const end = (await page.locator('.steps').boundingBox())!
    expect(end.y + end.height, `the end of the page at ${width} px`).toBeLessThanOrEqual(top)
    await page.evaluate(() => scrollTo(0, 0))
  }

  await page.unroute('**/_serverFn/**')
  await helped(page).tap()
  await expectStored(page)
  await onSave(page, (route) => route.abort())
  await angre(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 02:24:01 er ikke angret.Prøv igjen') // the highest bar
  for (const [i, [width, height]] of sizes.entries()) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => boxes(parts), `${width} px, not taken back`).toEqual(before[i])
    await page.evaluate(() => scrollTo(0, 1e6))
    const top = await page.locator(width === 844 || width === 568 ? '.lv-dock' : '.lv-undo').evaluate((one) => one.getBoundingClientRect().top)
    const end = (await page.locator('.steps').boundingBox())!
    expect(end.y + end.height, `the end of the page at ${width} px, not taken back`).toBeLessThanOrEqual(top)
    await expectAccessible(page, `not taken back, at ${width} px`)
    await page.evaluate(() => scrollTo(0, 0))
  }
})

test('on a low screen on its side the bar is clear of «Prøv igjen» on a picture that can’t be fetched', async ({ page, barn }) => {
  await openTen(page, barn)
  await page.waitForLoadState('networkidle')
  await helped(page).tap()
  await expectStored(page)
  await onSave(page, (route) => route.abort())
  await angre(page).tap()
  await expect(again(page)).toBeVisible()
  await page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))
  for (let i = 0; i < 3; i++) await next(page).tap() // the first three are here
  await expect(page.getByText('Får ikke hentet 02:24:46', { exact: true })).toBeVisible()
  for (const [width, height] of [[568, 232], [560, 280], [640, 264], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height })
    const button = (await page.locator('.not-fetched button').boundingBox())!
    const said = (await page.locator('.lv-undo').boundingBox())!
    expect(button.y + button.height, `${width} × ${height}`).toBeLessThanOrEqual(said.y)
  }
})

test('on a phone on its side both pages have the picture as high as the screen, and the buttons at the bottom of the column beside it', async ({ page, barn }) => {
  await openTen(page, barn)
  for (const url of [page.url(), barn.url]) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto(url)
    await expect(page.getByRole('img')).toBeVisible()
    expect(await page.locator('.lv-shot').boundingBox()).toEqual({ x: 0, y: 0, width: 580, height: 390 })
    await helped(page).tap()
    await expectStored(page)
    await expect.poll(() => boxes(page.locator('.lv-dock button')), 'when the press is over').toEqual([{ x: 596, y: 326, right: 700, bottom: 382 }, { x: 708, y: 326, right: 828, bottom: 382 }])
    expect(await boxes(page.locator('.lv-undo')), 'over the foot of the picture').toEqual([{ x: 16, y: 326, right: 564, bottom: 382 }])
    await expect(page.locator('.lv-dock svg').first()).toBeHidden()
    for (const part of await page.locator('header, .words, .ten > *, .say a, .steps button').all()) {
      const box = (await part.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(580)
      expect(box.y + box.height).toBeLessThanOrEqual(318)
    }
    // «Fjøset» keeps a row for «Prøv igjen» under its two ways in, so «Tall for 7 dager», last on the page, is scrolled to from under the buttons.
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([844, url === barn.url ? 445 : 390])
    await expectAccessible(page, 'on its side')
    await page.evaluate(() => scrollTo(0, 1e6))
    for (const box of await boxes(page.locator('.steps, .lv-way'))) expect(box.bottom).toBeLessThanOrEqual(318)
    await page.evaluate(() => scrollTo(0, 0))

    await page.setViewportSize({ width: 568, height: 320 }) // so low that the column scrolls: the picture stays
    await page.evaluate(() => scrollTo(0, 1e6))
    expect(await page.locator('.lv-shot').boundingBox()).toEqual({ x: 0, y: 0, width: 304, height: 320 })
    expect((await boxes(page.locator('.steps, .lv-way')))[0].bottom).toBeLessThanOrEqual(248)
  }
})

test('with a home indicator on its side, what is under the buttons on «Fjøset» is scrolled clear of them', async ({ page, barn }) => {
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 21, left: 47, right: 47 } })
  await page.setViewportSize({ width: 844, height: 390 })
  await open(page, barn.url)
  const connect = page.getByRole('link', { name: 'Koble til kamera' }) // «Prøv igjen» stands in the same place
  await connect.evaluate((link) => link.focus()) // as with the keyboard: `scroll-padding-bottom` brings it up
  const [dock] = await boxes(page.locator('.lv-dock'))
  expect(dock.bottom - dock.y, 'the buttons stand above the home indicator').toBe(8 + 56 + 8 + 21)
  expect((await boxes(connect))[0].bottom).toBeLessThanOrEqual(dock.y)
  await page.evaluate(() => scrollTo(0, 1e6))
  for (const box of await boxes(page.locator('.say > .lv-btn, .lv-way'))) expect(box.bottom).toBeLessThanOrEqual(dock.y)
})
