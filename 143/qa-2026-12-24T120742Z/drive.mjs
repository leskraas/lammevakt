import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
const [,, poc, port, label, out] = process.argv
const require = createRequire(poc + '/package.json')
const { chromium } = require('@playwright/test')
const AxeBuilder = require('@axe-core/playwright').default
const start = async (p, seed) => {
  const s = spawn('node', [poc + '/.output/server/index.mjs'], { env: { ...process.env, FARM_CODE: 'lam-eksempel', DATABASE_URL: 'memory', HOST: '127.0.0.1', PORT: String(p), SEED: seed } })
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${p}/`)).ok) return s } catch {} await new Promise(r => setTimeout(r, 100)) }
  throw new Error('no start')
}
const browser = await chromium.launch()
const phone = async (url, w = 180) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: 422 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  page.errors = []
  page.on('console', m => m.type() === 'error' && page.errors.push(m.text()))
  await page.goto(url)
  await page.getByLabel('Gårdskode').fill('lam-eksempel')
  await page.getByRole('button', { name: 'Åpne' }).tap()
  await page.getByRole('button', { name: 'Fødsel i gang' }).waitFor()
  return page
}
const measure = (page) => page.locator('.lv-unsaved').evaluateAll(fs => fs.map(f => {
  const s = getComputedStyle(f), b = f.getBoundingClientRect()
  const line = b.right - parseFloat(s.borderRightWidth), pad = line - parseFloat(s.paddingRight)
  const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT); let max = 0, word = 0
  while (w.nextNode()) {
    const t = w.currentNode
    const r = document.createRange(); r.selectNodeContents(t)
    for (const q of r.getClientRects()) max = Math.max(max, q.right)
    const i = t.textContent.indexOf('Vannblære')
    if (i >= 0) { r.setStart(t, i); r.setEnd(t, i + 9); for (const q of r.getClientRects()) word = Math.max(word, q.right) }
  }
  const buttons = [...f.querySelectorAll('button')].map(x => { const q = x.getBoundingClientRect(); return { name: x.textContent, left: +(q.left - b.left).toFixed(1), right: +(b.right - q.right).toFixed(1), w: Math.round(q.width), h: Math.round(q.height) } })
  return { frameRight: +b.right.toFixed(1), lineInner: +line.toFixed(1), paddingEnd: +pad.toFixed(1), textEnd: +max.toFixed(1), vannblaereEnd: +word.toFixed(1), gapToLine: +(line - max).toFixed(1), buttons, scrollW: document.documentElement.scrollWidth, vw: innerWidth }
}))
const sweep = async (page, name) => {
  for (const w of [180, 185, 190, 191, 195, 390]) {
    await page.setViewportSize({ width: w, height: 422 })
    console.log(label, name, w, JSON.stringify(await measure(page)))
    if ([180, 190, 191, 390].includes(w)) await page.locator('.lv-unsaved').first().evaluate(e => e.scrollIntoView({ block: 'start' })), await page.screenshot({ path: `${out}/1-${label}-${name}-${w}.png` })
  }
  await page.setViewportSize({ width: 180, height: 422 })
}
const axe = async (page, name) => {
  const r = await new AxeBuilder({ page }).analyze()
  console.log(label, name, 'axe serious/critical', r.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id))
}
const wait = (p) => p.waitForTimeout(700)
let server = await start(+port, 'Søye 2417:30')
let url = `http://127.0.0.1:${port}/`
try {
  const page = await phone(url)
  await page.route('**/_serverFn/**', r => r.abort())
  await wait(page)
  await page.getByRole('button', { name: /^Vannblære, Søye 2417/ }).tap()
  await page.locator('.lv-unsaved').waitFor()
  await sweep(page, 'vannblaere-unsaved'); await axe(page, 'unsaved')
  // keyboard: reach Prøv igjen and Forkast
  const seen = []
  for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.slice(0, 30))) }
  console.log(label, 'tab order', JSON.stringify(seen))
  await page.getByRole('button', { name: /^Prøv igjen, Søye/ }).focus(); await page.screenshot({ path: `${out}/1-${label}-focus-180.png` })
  // second step joins the message
  await wait(page)
  await page.getByRole('button', { name: /^Lam født, Søye 2417/ }).tap()
  await page.waitForTimeout(800)
  await sweep(page, 'two-steps-unsaved')
  // contact back: retry saves
  await page.unroute('**/_serverFn/**'); await wait(page)
  let posts = 0; page.on('request', r => r.url().includes('_serverFn') && posts++)
  await page.getByRole('button', { name: /^Prøv igjen, Søye/ }).tap()
  await page.locator('.lv-unsaved').waitFor({ state: 'detached' })
  console.log(label, 'retry saved; requests', posts)
  await page.screenshot({ path: `${out}/1-${label}-retried-180.png` })
  console.log(label, 'console errors (aborted requests included)', JSON.stringify([...new Set(page.errors)]))
  server.kill()
  // refused step: lone Forkast in the list, and failed undo on the lambing page
  server = await start(+port + 1, 'A:50,B:80:20'); url = `http://127.0.0.1:${+port + 1}/`
  const a = await phone(url), b = await phone(url)
  await wait(a); await a.getByRole('link', { name: 'Endre, B' }).tap(); await a.getByRole('heading', { level: 1, name: 'B' }).waitFor()
  await wait(b); await b.getByRole('button', { name: 'Lam født, B' }).tap(); await b.getByRole('button', { name: /^Lam født, 1 lam/ }).waitFor()
  await wait(a); await a.getByRole('button', { name: /^Angre «Vannblære»/ }).tap(); await a.locator('.lv-unsaved').waitFor()
  await sweep(a, 'refused-undo-page'); await axe(a, 'page')
  await wait(a); await a.getByRole('button', { name: 'Forkast' }).tap()
  await wait(a); await a.getByRole('link', { name: 'I gang' }).tap()
  await wait(b); await b.getByRole('button', { name: 'Ferdig, A' }).tap(); await b.getByText(/^A ferdig/).waitFor()
  await wait(a); await a.getByRole('button', { name: 'Vannblære, A' }).tap(); await a.locator('.lv-unsaved').waitFor()
  await sweep(a, 'refused-step-list'); await axe(a, 'refused list')
  await wait(a); await a.getByRole('button', { name: /^Forkast/ }).tap(); await a.waitForTimeout(300)
  console.log(label, 'after Forkast frames', await a.locator('.lv-unsaved').count())
} finally { server.kill(); await browser.close() }
