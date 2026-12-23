import { test } from './barn'
import { writeFileSync } from 'node:fs'
const E = 'test-results/' // where the pictures and the list go
test('places', async ({ page, barn }) => {
  test.setTimeout(120_000)
  let out = ''
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  const states: [string, () => void, string][] = [['new', () => {}, 'siden siste bilde'], ['old-52h', () => barn.age((52 * 60 + 8) * 60 + 5), '52 t 8 min uten bilder'], ['old-52h-no-answer', () => barn.silence(), 'uten svar']]
  for (const [name, act, text] of states) {
    act()
    await page.locator('.lv-num', { hasText: new RegExp(text.replace(/ /g, '\\s')) }).waitFor({ timeout: 20_000 })
    for (const [width, height] of [[390, 844], [390, 664], [390, 620], [360, 640], [375, 667], [375, 553], [320, 844], [320, 568], [195, 422], [844, 390]]) {
      await page.setViewportSize({ width, height })
      const y = async (n: string) => { const b = await page.getByRole(n === 'Prøv igjen' ? 'button' : 'link', { name: n }).boundingBox().catch(() => null); return b && Math.round(b.y * 10) / 10 }
      const gone = name.endsWith('answer') ? await y('Prøv igjen') : '-'
      out += `${name} ${width}x${height} Se natta ${await y('Se natta')} Prøv igjen ${gone} Tall ${await y('Tall for 7 dager')} page ${await page.evaluate(() => document.documentElement.scrollHeight)}\n`
      if ((width === 375 && height === 553) || (width === 390 && height === 844)) await page.screenshot({ path: `${E}fjoset-${name}-${width}x${height}.png`, fullPage: true })
    }
  }
  writeFileSync(E + 'fjoset-places.txt', out)
})
