import { expect } from '@playwright/test'
import { openFarm, test } from './serve'

test('with the text at 200 % the start field shows a whole name, and every button holds its words', async ({ page, serve }) => {
  await openFarm(page, (await serve(4166, { SEED: 'Søye 2417 i bingen:50:24,Binge 3:82::60:10' })).url)
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Vannblære \d\d:\d\d, Søye 2417/ })).toBeVisible()
  await page.route('**/_serverFn/**', (route) => route.abort())
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Ingen kontakt siden')).toBeVisible()
  await page.getByLabel('Søye eller binge').fill('Søye eller binge') // as long as the placeholder

  for (const width of [180, 195, 250, 260, 300, 320]) { // 180 and 195 px are 360 and 390 px phones with the text at 200 %
    await page.setViewportSize({ width, height: 422 })
    const spills = await page.locator('button, input').evaluateAll((all) =>
      all.filter((it) => it.scrollWidth > it.clientWidth).map((it) => `${it.textContent || 'the field'}: ${it.scrollWidth} in ${it.clientWidth}`))
    expect(spills, `at ${width} px`).toEqual([])
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const [last, bottom] = await Promise.all([page.getByRole('listitem').last().boundingBox(), page.locator('.bottom').boundingBox()])
    expect(last!.y + last!.height, `the bar leaves room for the list at ${width} px`).toBeLessThanOrEqual(bottom!.y)
  }
})
