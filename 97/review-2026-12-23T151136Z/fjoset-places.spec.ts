import { expect } from '@playwright/test'
import { test } from './barn'
const E = process.env.EVID!
test('probe', async ({ page, barn }) => {
  test.setTimeout(120000)
  await barn.upload(page, '#345'); await page.goto(barn.url)
  const m = async (state: string) => { for (const [width, height] of [[390,844],[320,844],[375,553],[320,568],[360,560],[844,390]]) {
    await page.setViewportSize({ width, height })
    const y = await page.evaluate(() => [...document.querySelectorAll('main a, main button')].map((e) => `${e.textContent}: ${e.getBoundingClientRect().y.toFixed(1)}`).join(', ') + ' facts ' + document.querySelector('.lv-facts')!.getBoundingClientRect().height)
    console.log('M', state, `${width}x${height}`, y)
    if (process.env.SHOTS && [553, 844].includes(height)) await page.screenshot({ path: `${E}/fjoset-${state}-${width}x${height}.png`, fullPage: true })
  } }
  await expect(page.locator('.lv-num')).toContainText('siden siste bilde'); await m('picture')
  barn.age(38 * 60); await expect(page.locator('.lv-num')).toHaveText('38 min uten bilder', { timeout: 15000 }); await m('old')
  barn.age(52 * 3600 + 480); await expect(page.locator('.lv-num')).toContainText('52 t', { timeout: 15000 }); await m('days-old')
  barn.silence(); await expect(page.getByRole('button')).toBeVisible({ timeout: 20000 }); await m('days-old-no-answer')
})
