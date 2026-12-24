import { expect } from '@playwright/test'
import { openFarm, test } from './serve'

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
