import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { ewe, eweWithLamb } from '../src/example/pictures.ts'

// Makes demo/ewe.jpg and demo/lamb.jpg from the example night's own drawings. Run again only when those change:
// node --experimental-strip-types demo/draw.ts
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
for (const [name, { src }] of [['ewe', ewe()], ['lamb', eweWithLamb()]] as const) {
  await page.setContent(`<body style="margin:0"><img src="${src}">`)
  await page.locator('img').evaluate((image: HTMLImageElement) => image.decode())
  writeFileSync(new URL(`${name}.jpg`, import.meta.url), await page.screenshot({ type: 'jpeg', quality: 72 }))
}
await browser.close()
