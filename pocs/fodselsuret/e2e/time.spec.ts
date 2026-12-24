import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, type Route } from '@playwright/test'
import { clockTime, MINUTE } from '../src/clock'
import { openFarm, openOther, settle, tapEarlier, test } from './serve'

// Setting a step's time on the lambing's page. The rules without a browser: actions.spec.ts and clock.spec.ts.

const calls = '**/_serverFn/**'
const gone = (route: Route) => route.abort()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page) => page.locator('input[type=time]')
const rows = (page: Page) => page.locator('.lv-list').getByRole('listitem')
const ago = (minutes: number) => clockTime(Date.now() - minutes * MINUTE)
const range = (page: Page) => page.locator('.lv-time > div > p')
const told = (page: Page) => page.locator('.lv-time [role=status]') // read aloud when it comes
const lightButton = (page: Page) => page.locator('.lv-time .lv-main')
const top = async (page: Page) => (await lightButton(page).boundingBox())!.y
const frame = (page: Page) => page.locator('.lv-unsaved')

/** What the page says the time of a step is, so a test that crosses a minute still holds. */
const timeOf = (page: Page, step: string) => rows(page).filter({ hasText: step }).locator('b').innerText()
/** The clock that is `minutes` after `time`. */
function plus(time: string, minutes: number) {
  const all = (Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes + 1440) % 1440
  return `${String(Math.floor(all / 60)).padStart(2, '0')}:${String(all % 60).padStart(2, '0')}`
}

async function openPage(page: Page, name: string) {
  const link = page.getByRole('link', { name: `Endre, ${name}`, exact: true })
  await expect(link).toBeVisible()
  await settle(page)
  await link.tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
}

async function save(page: Page, name = 'Lagre tid') {
  await settle(page)
  await page.locator('.lv-time').getByRole('button', { name, exact: true }).tap()
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
}

test('a late tap is put right in three taps, and the clock follows, also after a reload on a second phone', async ({ page, browser, serve }) => {
  const { url } = await serve(4178, { SEED: 'A:80:24' })
  await openFarm(page, url)
  await openPage(page, 'A') // 1: «Endre»
  const before = await timeOf(page, 'Vannblære')
  await expect(field(page)).toHaveValue(before)
  await button(page, '−5 min').tap() // 2
  const after = plus(before, -5)
  await expect(field(page)).toHaveValue(after)
  expect(await timeOf(page, 'Vannblære'), 'only the field changes').toBe(before)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
  await save(page) // 3
  await expect(field(page)).toHaveCount(0)
  await expect(button(page, 'Endre tid, Vannblære')).toBeFocused()
  expect(await timeOf(page, 'Vannblære')).toBe(after)
  await expect(page.getByText(/^(29|30) min siden vannblære$/)).toBeVisible()
  await expect(button(page, `Angre «Vannblære» ${after}`)).toBeVisible()

  const other = await openOther(browser, url)
  for (const phone of [page, other]) {
    await phone.reload()
    await expect(phone.getByText(/^(29|30|31) min siden vannblære$/)).toBeVisible()
  }
})

test('any step can be set with the time picker, one form at a time, and a time outside the range is not saved', async ({ page, serve }) => {
  await openFarm(page, (await serve(4179, { SEED: 'A:80:50:20' })).url)
  await openPage(page, 'A')
  const [start, waterBag, lamb] = await Promise.all(['Fødsel i gang', 'Vannblære', 'Lam født'].map((step) => timeOf(page, step)))
  await expect(range(page)).toHaveText(new RegExp(`^Mellom ${waterBag} og (${ago(0)}|${ago(-1)})$`))

  await button(page, 'Endre tid, Fødsel i gang').tap()
  await expect(field(page)).toHaveCount(1)
  await expect(range(page)).toHaveText(`Senest ${waterBag}`)
  await button(page, 'Lukk, Fødsel i gang').tap()
  await expect(field(page)).toHaveCount(0)

  await button(page, 'Endre tid, Vannblære').tap()
  await expect(range(page)).toHaveText(`Mellom ${start} og ${lamb}`)
  const sent: string[] = []
  page.on('request', (request) => request.method() === 'POST' && sent.push(request.url()))
  const place = (await range(page).boundingBox())!.y
  await expect(told(page).locator('p:visible'), 'the range changes with the clock, and is not read aloud').toHaveCount(0)
  for (const outside of [plus(start, -1), plus(lamb, 1), '']) {
    await field(page).fill(outside)
    await expect(told(page).locator('.said')).toBeVisible()
    await expect(told(page)).toHaveText(`Må være mellom ${start} og ${lamb}.`)
    await expect(field(page)).toHaveCSS('border', '2px solid rgb(238, 241, 236)')
    await expect(button(page, 'Lagre tid')).toHaveCSS('background-color', 'rgb(58, 68, 59)')
    expect((await told(page).boundingBox())!.y).toBe(place)
    await settle(page)
    await button(page, 'Lagre tid').tap({ force: true }) // Playwright waits for a button that is not `aria-disabled`
    await expect(field(page)).toHaveValue(outside)
  }
  expect(sent).toEqual([])
  expect(await timeOf(page, 'Vannblære')).toBe(waterBag)

  for (const edge of [start, lamb]) {
    await field(page).fill(edge)
    await save(page)
    await expect.poll(() => timeOf(page, 'Vannblære')).toBe(edge)
    await button(page, 'Endre tid, Vannblære').tap()
  }
})

test('the server refuses a time outside the range or in the future, and moves nothing', async ({ page, serve }) => {
  await openFarm(page, (await serve(4180, { SEED: 'A:80:24' })).url)
  await openPage(page, 'A')
  const before = await page.locator('.lv-list b').allInnerTexts()
  const sent = page.waitForRequest((request) => request.method() === 'POST')
  await button(page, '−1 min').tap()
  await save(page)
  const request = await sent
  const time = String(request.postData()!.match(/1\d{12}/))
  for (const minutes of [-90, 60]) { // before the start, and in the future
    const body = request.postData()!.replace(time, String(Number(time) + minutes * MINUTE))
    const answer = await page.request.post(request.url(), { headers: await request.allHeaders(), data: body })
    expect(answer.status()).toBe(200)
    expect(await answer.text()).toContain('refused')
  }
  await page.reload()
  expect(await page.locator('.lv-list b').allInnerTexts()).toEqual([before[0], plus(before[1], -1)])
})

test('with the server stopped the form stays open with the new time, until «Prøv igjen»', async ({ page, serve }) => {
  await openFarm(page, (await serve(4181, { SEED: 'A:80:24' })).url)
  await openPage(page, 'A')
  const before = await timeOf(page, 'Vannblære')
  const after = plus(before, -5)
  await page.route(calls, gone)
  await button(page, '−5 min').tap()
  await save(page)
  await expect(field(page)).toHaveValue(after)
  await expect(frame(page)).toHaveText(`«Vannblære» ${after} er ikke lagret. Tiden er fortsatt ${before}.`)
  await expect(frame(page)).toHaveCSS('border', '1px dashed rgb(115, 125, 116)')
  expect(await timeOf(page, 'Vannblære')).toBe(before)

  await test.step('closed, or in the list, it is still there', async () => {
    await button(page, 'Lukk, Vannblære').tap()
    await expect(frame(page)).toContainText(`«Vannblære» ${after} er ikke lagret.`)
    await settle(page)
    await page.getByRole('link', { name: 'I gang' }).tap()
    await expect(frame(page)).toContainText(`«Vannblære» ${after} er ikke lagret. Tiden er fortsatt ${before}.`)
    await openPage(page, 'A')
    await expect(field(page)).toHaveValue(after)
  })
  await page.unroute(calls, gone)
  await save(page, 'Prøv igjen')
  await expect(frame(page)).toHaveCount(0)
  await expect(button(page, 'Endre tid, Vannblære')).toBeFocused()
  expect(await timeOf(page, 'Vannblære')).toBe(after)
})

test('a time the server refuses after a step on the other phone stays with the reason until «Forkast»', async ({ page, browser, serve }) => {
  const { url } = await serve(4182, { SEED: 'A:80:24,B:60:20' })
  await openFarm(page, url)
  await openPage(page, 'A')
  const [start, waterBag] = [await timeOf(page, 'Fødsel i gang'), await timeOf(page, 'Vannblære')]
  const other = await openOther(browser, url)
  await openPage(other, 'A')
  await button(other, 'Endre tid, Fødsel i gang').tap()
  await field(other).fill(plus(waterBag, -2))
  await save(other)

  await button(page, '−5 min').tap()
  await save(page)
  await expect(field(page)).toHaveCount(0)
  await expect(frame(page)).toHaveText(new RegExp(`^«Vannblære» ${plus(waterBag, -5)} er ikke lagret\\. Må være mellom ${plus(waterBag, -2)} og \\d\\d:\\d\\d\\.Forkast$`))
  expect(await timeOf(page, 'Vannblære')).toBe(waterBag)
  expect(start).not.toBe(await timeOf(page, 'Fødsel i gang'))
  await settle(page)
  await button(page, 'Forkast, A').tap()
  await expect(frame(page)).toHaveCount(0)
  await expect(page.locator(':focus')).toHaveCount(1)

  await page.getByRole('link', { name: 'I gang' }).tap()
  await openPage(page, 'B')
  const bag = await timeOf(page, 'Vannblære')
  await other.getByRole('link', { name: 'I gang' }).tap()
  await settle(other)
  await button(other, 'Ferdig, B').tap()
  await expect(other.getByText(/^B ferdig/)).toBeVisible()
  await button(page, '−5 min').tap()
  await settle(page)
  await button(page, 'Lagre tid').tap()
  await expect(page.locator('.lv-num'), 'the page is now the finished lambing’s').toContainText('fra start til ferdig')
  await expect(frame(page)).toHaveText(new RegExp(`^«Vannblære» ${plus(bag, -5)} er ikke lagret\\. Fødselen er ferdig \\d\\d:\\d\\d\\.Forkast$`))

  await test.step('after «Angre «Ferdig»» it can be tried again, in the form', async () => {
    await settle(page)
    await page.getByRole('button', { name: /^Angre «Ferdig»/ }).tap()
    await expect(field(page)).toHaveValue(plus(bag, -5))
    await save(page, 'Prøv igjen')
    await expect(frame(page)).toHaveCount(0)
    expect(await timeOf(page, 'Vannblære')).toBe(plus(bag, -5))
  })
})

test('after a new time the undo bar in the list has it too, and takes back the step', async ({ page, serve }) => {
  await openFarm(page, (await serve(4183, { SEED: 'A:80' })).url)
  await expect(button(page, 'Vannblære, A')).toBeVisible()
  await settle(page)
  await button(page, 'Vannblære, A').tap()
  const bar = page.locator('.lv-undo')
  await expect(bar).toBeVisible()
  await openPage(page, 'A')
  const after = plus(await timeOf(page, 'Vannblære'), -5)
  await button(page, '−5 min').tap()
  await save(page)
  await expect(field(page)).toHaveCount(0)
  await settle(page)
  await page.getByRole('link', { name: 'I gang' }).tap()
  await expect(bar).toContainText(`A: Vannblære ${after}`)
  await settle(page)
  await button(page, 'Angre, A').tap()
  await expect(page.getByText(/^Pressveer i 1 t 2\d min$/)).toBeVisible()
})

test('an older refusal follows a new time: a step that fits now can be tried again, and the others name the right time', async ({ page, browser, serve }) => {
  const { url } = await serve(4184, { SEED: 'A:80:24:5,B:70,C:60:24' })
  await openFarm(page, url)
  const other = await openOther(browser, url)
  const message = page.locator('.page > .lv-unsaved')
  const buttons = message.getByRole('button')

  await test.step('a «Lam født» from before the lamb', async () => {
    await expect(page.getByRole('link', { name: 'Endre, A' })).toBeVisible()
    await settle(page)
    await tapEarlier(page, 8)
    await page.getByRole('button', { name: /^Lam født, .*, A$/ }).tap()
    await expect(frame(page)).toContainText('Siste steg er «Lam født»')
    await openPage(page, 'A')
    await expect(buttons).toHaveText(['Forkast'])
    await button(page, '−1 min').tap()
    await save(page)
    await expect(message, 'still after the tap').toContainText(`Siste steg er «Lam født» ${await timeOf(page, 'lam 1')}.`)
    await expect(buttons).toHaveText(['Forkast'])
    await button(page, 'Endre tid, Lam født, lam 1').tap()
    await button(page, '−5 min').tap()
    await save(page)
    await expect(buttons).toHaveText(['Prøv igjen', 'Forkast'])
    await settle(page)
    await button(page, 'Prøv igjen, A').tap()
    await expect(message).toHaveCount(0)
    await expect(rows(page).filter({ hasText: 'lam 2' })).toBeVisible()
    await page.getByRole('link', { name: 'I gang' }).tap()
  })

  await test.step('a «Vannblære» after a lamb never fits', async () => {
    await settle(other)
    await button(other, 'Lam født, B').tap()
    await expect(other.locator('.lv-undo')).toContainText('B:')
    await settle(page)
    await button(page, 'Vannblære, B').tap()
    await expect(frame(page)).toContainText('Siste steg er «Lam født»')
    await openPage(page, 'B')
    await button(page, '−5 min').tap()
    await save(page)
    await expect(message).toContainText(`Siste steg er «Lam født» ${await timeOf(page, 'lam 1')}.`)
    await expect(buttons).toHaveText(['Forkast'])
    await page.getByRole('link', { name: 'I gang' }).tap()
  })

  await test.step('an undo', async () => {
    await openPage(page, 'C')
    await settle(other)
    await button(other, 'Lam født, C').tap()
    await expect(other.locator('.lv-undo')).toContainText('C:')
    await settle(page)
    await page.locator('.undo').getByRole('button').tap()
    await expect(message).toContainText('er ikke angret. Siste steg er «Lam født»')
    await button(page, 'Endre tid, Lam født, lam 1').tap()
    await button(page, '−5 min').tap()
    await save(page)
    await expect(message).toContainText(`er ikke angret. Siste steg er «Lam født» ${await timeOf(page, 'lam 1')}.`)
    await expect(buttons).toHaveText(['Forkast'])
  })
})

test('a slow save leaves the focus in the form that was opened since', async ({ page, serve }) => {
  await openFarm(page, (await serve(4185, { SEED: 'A:80:50:20' })).url)
  await openPage(page, 'A')
  const before = await timeOf(page, 'Lam født')
  await page.route(calls, async (route) => {
    await page.waitForTimeout(1500)
    await route.continue()
  })
  await button(page, '−5 min').tap()
  await settle(page)
  await button(page, 'Lagre tid').tap()
  await button(page, 'Endre tid, Vannblære').tap()
  await field(page).focus()
  await expect.poll(() => timeOf(page, 'Lam født')).toBe(plus(before, -5))
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  await expect(field(page)).toBeFocused()
  await expect(button(page, 'Lukk, Vannblære')).toBeVisible()
})

test('a refused time comes into view and names its lamb, also from the form of the last step', async ({ page, browser, serve }) => {
  const { url } = await serve(4187, { SEED: 'A:80:70:60:50:40:30' })
  await page.setViewportSize({ width: 390, height: 560 })
  await openFarm(page, url)
  await openPage(page, 'A')
  const other = await openOther(browser, url)
  await openPage(other, 'A')
  await button(other, 'Endre tid, Lam født, lam 3').tap()
  await field(other).fill(plus(await timeOf(other, 'lam 4'), -2))
  await save(other)

  await button(page, '−5 min').tap()
  await lightButton(page).evaluate((it) => it.scrollIntoView({ block: 'end' }))
  await save(page)
  await expect(frame(page)).toContainText(`«Lam født, lam 4» ${plus(await timeOf(page, 'lam 4'), -5)} er ikke lagret. Må være mellom`)
  await expect(frame(page)).toBeInViewport({ ratio: 0.99 }) // all of it, but for a part of a pixel

  await test.step('also when the other phone ended the lambing, and an earlier time has the same message', async () => {
    await other.getByRole('link', { name: 'I gang' }).tap()
    await settle(other)
    await button(other, 'Ferdig, A').tap()
    await expect(other.getByText(/^A ferdig/)).toBeVisible()
    await button(page, 'Endre tid, Lam født, lam 3').tap()
    await button(page, '−1 min').tap()
    await lightButton(page).evaluate((it) => it.scrollIntoView({ block: 'end' }))
    await settle(page)
    await button(page, 'Lagre tid').tap()
    await expect(page.locator('.lv-num')).toContainText('4 lam på')
    await expect(frame(page)).toHaveText(/^«Lam født, lam 4» .* og «Lam født, lam 3» .* er ikke lagret\. Fødselen er ferdig/)
    await expect(frame(page)).toBeInViewport({ ratio: 0.99 })
  })
})

test('only «Prøv igjen» sends a time that is not saved, and then the focus is on «Endre tid»', async ({ page, serve }) => {
  await openFarm(page, (await serve(4188, { SEED: 'A:80:24' })).url)
  await openPage(page, 'A')
  const before = await timeOf(page, 'Vannblære')
  await page.route(calls, gone)
  await button(page, '−5 min').tap()
  await save(page)
  await expect(frame(page)).toBeVisible()
  await page.unroute(calls, gone)
  await page.getByRole('link', { name: 'I gang' }).tap()
  await settle(page)
  await button(page, 'Lam født, A').tap()
  await expect(page.locator('.lv-undo')).toContainText('A: Lam født')
  await expect(frame(page)).toContainText(`Tiden er fortsatt ${before}.`)

  await openPage(page, 'A')
  await button(page, 'Lukk, Vannblære').tap()
  await settle(page)
  await button(page, 'Prøv igjen, A').tap()
  await expect(frame(page)).toHaveCount(0)
  await expect(button(page, 'Endre tid, Vannblære')).toBeFocused()
  expect(await timeOf(page, 'Vannblære')).toBe(plus(before, -5))
})

test('the light button stays where it is, whatever the form says above it', async ({ page, serve }) => {
  await openFarm(page, (await serve(4186, { SEED: 'A:80:50:20' })).url)
  await openPage(page, 'A')
  const outside = plus(await timeOf(page, 'Fødsel i gang'), -10)
  await button(page, 'Endre tid, Vannblære').tap()
  const before = await field(page).inputValue()
  for (const width of [195, 320, 340, 360, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await field(page).fill(before)
    const place = await top(page)
    expect.soft((await field(page).boundingBox())!.width, `room for AM and PM at ${width} px`).toBeGreaterThan(110)
    await field(page).fill(outside)
    await expect(told(page).locator('.said')).toBeVisible()
    expect.soft(await top(page), `at ${width} px`).toBe(place)
  }
  await field(page).fill(before)
  await page.route(calls, gone)
  await button(page, '−5 min').tap()
  await save(page)
  await expect(frame(page)).toBeVisible()
  const place = await top(page)
  await button(page, '−1 min').tap()
  await expect(frame(page), 'it is still not saved').toBeVisible()
  await expect(lightButton(page)).toHaveText('Lagre tid')
  expect(await top(page)).toBe(place)
  await field(page).fill(outside)
  await expect(told(page).locator('.said')).toBeVisible()
  await expect(frame(page)).toBeHidden()
  expect(await top(page)).toBe(place)
})
