import { appendFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './barn'
// The real page in one frame per phone, so nothing is resized.
const sizes = [...[320, 330, 340, 344, 350, 360, 370, 375, 380, 385, 388, 389, 390, 391, 393, 400, 402, 405, 410, 412, 414, 420, 430].map((w) => [w, 844]), [320, 568], [375, 553], [390, 664]]
const put = (row: any) => appendFileSync(process.env.OUT!, JSON.stringify(row) + '\n')
for (let m = 0; m < 12; m++) test(`month ${m + 1}`, async ({ page, barn }) => {
  test.setTimeout(280_000)
  const at = Date.UTC(2026, m, 28, 18, 8, 58)
  barn.setClock(new Date(at).toISOString())
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await page.evaluate((sizes) => {
    document.documentElement.innerHTML = '<head></head><body></body>'
    for (const [w, h] of sizes) {
      const f = document.createElement('iframe')
      f.src = '/'; f.style.cssText = `width:${w}px;height:${h}px;border:0`; f.name = `${w}x${h}`
      document.body.append(f)
    }
  }, sizes)
  const all = (what: string) => expect.poll(() => page.evaluate((what) => [...document.querySelectorAll('iframe')].filter((f) => !f.contentDocument?.querySelector('.say')?.textContent!.includes(what)).length, what), { timeout: 40_000 }).toBe(0)
  const places = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('iframe')].map((f) => [f.name, [...f.contentDocument!.querySelectorAll('main > a, .say > a')].map((a) => +a.getBoundingClientRect().y.toFixed(2))])))
  await all('siden siste bilde')
  put({ m: m + 1, h: 0, answer: await places() })
  for (const h of [20, 52, 99, 120, 200, 720, 1344]) {
    const age = h * 3600 + 48 * 60 + 5
    barn.setClock(new Date(at + age * 1000).toISOString())
    barn.age(age)
    await all(`${h} t 48 min uten bilder`)
    const answer = await places()
    barn.silence()
    await all('uten svar')
    put({ m: m + 1, h, answer, silent: await places(), said: await page.evaluate(() => document.querySelector('iframe')!.contentDocument!.querySelector('.lv-facts')!.textContent) })
    barn.wake()
    await all('uten bilder')
  }
})
