import { expect, type Page } from '@playwright/test'
import { openFarm, test } from './serve'

/** Each piece of text in a dashed frame that runs past the frame's own padding. */
const pastThePadding = (page: Page) => page.locator('.lv-unsaved').evaluateAll((frames) => frames.flatMap((frame) => {
  const { borderRightWidth, paddingRight } = getComputedStyle(frame)
  const end = frame.getBoundingClientRect().right - parseFloat(borderRightWidth) - parseFloat(paddingRight)
  const texts = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT)
  const past: string[] = []
  while (texts.nextNode()) {
    const range = document.createRange()
    range.selectNodeContents(texts.currentNode)
    const right = Math.max(...[...range.getClientRects()].map((line) => line.right))
    if (right > end) past.push(`${texts.currentNode.textContent}: ${right} past ${end}`)
  }
  return past
}))

test('with the text at 200 % the start field shows a whole name, every button holds its words, and nothing runs outside its card', async ({ page, serve }) => {
  await openFarm(page, (await serve(4166, { SEED: 'Søye 2417 i bingen:50:24,Binge 3:82::60:10,Søye 2388:30' })).url)
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3)
  await expect(page.getByRole('button', { name: /^Vannblære \d\d:\d\d, Søye 2417/ })).toBeVisible()
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Ingen kontakt siden')).toBeVisible()
  await page.waitForTimeout(700) // taps wait 600 ms after the list changes
  await page.getByRole('button', { name: 'Vannblære, Søye 2388' }).tap()
  await expect(page.getByRole('button', { name: 'Forkast, Søye 2388' })).toBeVisible()
  await expect(page.locator('.lv-big', { hasText: /1 t \d+ min/ })).toHaveCount(1)
  await page.getByLabel('Søye eller binge').fill('Søye eller binge') // as long as the placeholder

  for (const width of [180, 195, 250, 260, 300, 320]) { // 180 and 195 px are 360 and 390 px phones with the text at 200 %
    await page.setViewportSize({ width, height: 422 })
    const spills = await page.locator('button, input').evaluateAll((all) =>
      all.filter((it) => it.scrollWidth > it.clientWidth).map((it) => `${it.textContent || 'the field'}: ${it.scrollWidth} in ${it.clientWidth}`))
    expect(spills, `at ${width} px`).toEqual([])
    const outside = await page.locator('.lv-lamb').evaluateAll((cards) => cards.flatMap((card) => {
      const right = (it: Element) => it.getBoundingClientRect().right
      const frame = card.querySelector('.lv-unsaved')
      return [
        ...[...card.querySelectorAll('*')].filter((it) => right(it) > right(card)),
        ...(frame ? [...frame.querySelectorAll('*')].filter((it) => right(it) > right(frame)) : []),
      ].map((it) => it.textContent)
    }))
    expect(outside, `past the card or the dashed frame at ${width} px`).toEqual([])
    expect(await pastThePadding(page), `the message keeps off the dashed frame at ${width} px`).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page is no wider than the phone').toBe(width)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const [last, bottom] = await Promise.all([page.getByRole('listitem').last().boundingBox(), page.locator('.bottom').boundingBox()])
    expect(last!.y + last!.height, `the bar leaves room for the list at ${width} px`).toBeLessThanOrEqual(bottom!.y)
  }
})

test('with the text at 200 % a name beside «Ferdig» keeps its words whole', async ({ page, serve }) => {
  await openFarm(page, (await serve(4167, { SEED: 'Søye 2417 i bingen:50,Binge 3:82::60:10' })).url)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Binge 3', 'Søye 2417 i bingen'])

  for (const width of [180, 195, 250, 251, 260, 300, 320]) {
    await page.setViewportSize({ width, height: 422 })
    const split = await page.getByRole('heading', { level: 2 }).evaluateAll((names) =>
      names.flatMap((name) => {
        const text = name.firstChild as Text
        return [...text.data.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
          const range = document.createRange()
          range.setStart(text, index)
          range.setEnd(text, index + word.length)
          const lines = new Set([...range.getClientRects()].map(({ top }) => top)).size
          return lines > 1 ? [`${word}: ${lines} lines`] : []
        })
      }))
    expect(split, `at ${width} px`).toEqual([])
  }
})

/** The only button in the dashed frame has its word under the message, and room between itself and the frame. */
async function expectLinedUp(page: Page) {
  for (const width of [180, 195, 390]) {
    await page.setViewportSize({ width, height: 422 })
    expect(await pastThePadding(page), `the message keeps off the dashed frame at ${width} px`).toEqual([])
    const left = await page.locator('.lv-unsaved').evaluate((frame) => {
      const word = document.createRange()
      word.selectNodeContents(frame.querySelector('button')!)
      const from = (it: Element | Range) => it.getBoundingClientRect().left - frame.getBoundingClientRect().left
      return { message: from(frame.querySelector('p')!), word: from(word), button: from(frame.querySelector('button')!) }
    })
    expect(left.word, `lined up at ${width} px`).toBeCloseTo(left.message, 0)
    expect(left.button, `off the frame at ${width} px`).toBeGreaterThanOrEqual(3) // the frame's line is 1 px
  }
}

test('with the text at 200 % a lone «Forkast» lines up with its message, and pressed it stays off the dashed frame', async ({ page, browser, serve }) => {
  const { url } = await serve(4189, { SEED: 'A:50,B:80:20' })
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  const tap = async (phone: Page, name: string | RegExp, role: 'button' | 'link' = 'button') => {
    await phone.waitForTimeout(700) // taps wait 600 ms after the list changes
    await phone.getByRole(role, { name }).tap()
  }
  for (const phone of [page, other]) {
    await openFarm(phone, url)
    await expect(phone.getByRole('heading', { level: 2 })).toHaveText(['B', 'A'])
  }

  // an undo on the lambing's page
  await tap(page, 'Endre, B', 'link')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('B')
  await tap(other, 'Lam født, B')
  await expect(other.getByRole('button', { name: /^Lam født, 1 lam/ })).toBeVisible()
  await tap(page, /^Angre «Vannblære»/)
  await expect(page.locator('.lv-unsaved').getByRole('button')).toHaveText(['Forkast'])
  await expectLinedUp(page)

  // a step in the list
  await tap(page, 'Forkast')
  await tap(page, 'I gang', 'link')
  await tap(other, 'Ferdig, A')
  await expect(other.getByText(/^A ferdig/)).toBeVisible()
  await tap(page, 'Vannblære, A')
  await expect(page.locator('.lv-unsaved').getByRole('button')).toHaveText(['Forkast'])
  await expectLinedUp(page)
})
