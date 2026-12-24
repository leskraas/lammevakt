import { expect, type Page, type Request, type Response, type Route } from '@playwright/test'
import { asksFor, CODE, expectGoodPage, test } from './barn'

test.use({ timezoneId: 'Pacific/Auckland' }) // the farmer's phone may be set to anything

const NOW = '2027-04-07T01:12:20Z' // 03:12:20 in Norway
const lamb = (page: Page) => page.getByRole('button', { name: 'Lam født nå' })
const helped = (page: Page) => page.getByRole('button', { name: 'Måtte hjelpe' })
const bar = (page: Page) => page.getByRole('status').last()
const angre = (page: Page) => bar(page).getByRole('button', { name: 'Angre' })
const again = (page: Page) => bar(page).getByRole('button', { name: 'Prøv igjen' })
const inTime = { timeout: 12_000 }

/** What the server answers to each save, as the database holds it. */
function savesOf(page: Page) {
  const saves: Promise<Record<string, any>>[] = []
  page.on('response', (answer) => answer.request().method() === 'POST' && saves.push(markIn(answer)))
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
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
  await expect(bar(page)).toHaveText('Lam født 03:12Angre')
  expect(await words.boundingBox(), 'the words have not moved').toMatchObject({ x: place!.x, y: place!.y })
  await expectGoodPage(page)

  await helped(page).tap()
  await expect(bar(page)).toHaveText('Måtte hjelpe 03:12Angre')
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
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
    await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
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
  await later(page, 45_000) // to 03:13, and still within 60 seconds of the first tap
  const saves = savesOf(page)
  await lamb(page).tap()
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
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
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
  expect(Math.abs((await saves())[0].at - Date.parse(NOW))).toBeLessThan(15_000)
})

test('on a small phone, and with text at 200 %, the bar’s words stand clear of «Lagrer» and still when it goes', async ({ page, barn }) => {
  await open(page, barn.url)
  let answer = () => {}
  await onSave(page, async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.continue()
  })
  const words = bar(page).locator('p')
  const sizes = [180, 195, 250, 251, 280, 319, 320, 390]
  const places = async () => {
    const at = []
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 844 })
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
  for (const [i, width] of sizes.entries()) {
    await page.setViewportSize({ width, height: 844 })
    const lagrer = (await bar(page).getByText('Lagrer').boundingBox())!
    for (const line of before[i]) expect(line.right + 4 <= lagrer.x || line.bottom <= lagrer.y + 1, `clear of «Lagrer» at ${width} px`).toBe(true)
  }
  answer()
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
  expect(await places()).toEqual(before)
  for (const width of [351, 360]) {
    await page.setViewportSize({ width, height: 844 })
    const lines = await helped(page).evaluate((button) => {
      const range = document.createRange()
      range.selectNodeContents(button.lastChild!)
      return range.getClientRects().length
    })
    expect(lines, `«Måtte hjelpe» on one line at ${width} px`).toBe(1)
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
  await expect(bar(page).getByRole('img', { name: 'Lagret' })).toBeVisible()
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
