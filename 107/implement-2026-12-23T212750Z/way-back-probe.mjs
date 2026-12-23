import { readFileSync } from 'node:fs'
import { APP, QA, chromium, setClock } from './lib.mjs'
setClock('2027-04-07T04:41:20Z')
const all = () => readFileSync(`${QA}/proxy-log`, 'utf8').trim().split('\n')
const ids = (from) => all().slice(from).filter((l) => l.includes('/pictures/')).map((l) => l.split(' ')[2].split('/').pop())
for (const channel of [undefined, 'chromium']) for (const [name, during] of [['39 steps, then 60 s', async (p) => { for (let i = 0; i < 39; i++) { await p.getByRole('button', { name: 'Neste' }).tap(); await p.waitForTimeout(700) } await p.waitForTimeout(60000) }], ['one forced garbage collection on ten minutes (what a phone does when it needs memory)', async (p, cdp) => { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(500) }]]) {
  const browser = await chromium.launch({ channel }), context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  await context.request.post(APP, { form: { code: 'lam-eksempel' } })
  const page = await context.newPage(), cdp = await context.newCDPSession(page)
  const start = all().length
  await page.goto(APP); await page.getByRole('link', { name: 'Se natta' }).tap()
  const c = page.getByRole('link', { name: 'Bilder fra 02:20', exact: true })
  await c.waitFor(); await c.scrollIntoViewIfNeeded(); await page.waitForTimeout(2500)
  await c.tap(); await page.getByRole('status').getByText('av 40').waitFor(); await page.waitForTimeout(500)
  await during(page, cdp)
  const before = new Set(ids(start)), mid = all().length
  await page.goBack(); await c.waitFor(); await page.waitForTimeout(2500)
  const again = ids(mid)
  console.log(`${channel ?? 'headless shell'}, ${name}: ${again.length} downloads on the way back, ${again.filter((i) => before.has(i)).length} of them a second download`)
  await c.tap(); await page.getByRole('status').getByText('av 40').waitFor()
  const third = all().length
  for (let i = 0; i < 39; i++) { await page.getByRole('button', { name: 'Neste' }).tap(); await page.waitForTimeout(150) }
  await page.waitForTimeout(500); await cdp.send('HeapProfiler.collectGarbage')
  for (let i = 0; i < 39; i++) { await page.getByRole('button', { name: 'Forrige' }).tap(); await page.waitForTimeout(150) }
  await page.waitForTimeout(1000)
  const now = ids(start)
  console.log(`   opened again, 39 steps forward and back with a garbage collection between: ${ids(third).length} downloads; in the whole visit ${now.length} downloads of ${new Set(now).size} pictures`)
  await browser.close()
}
