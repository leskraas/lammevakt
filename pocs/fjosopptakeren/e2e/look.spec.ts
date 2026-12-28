import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { asksFor, expectAccessible, expectGoodPage, shot, takeUp, test } from './barn'

const SHOTS = process.env.SHOTS
const inTime = { timeout: 15_000 }
const sideways = (page: Page) => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])

/** At most 90 words on a screen (M12). */
async function expectFewWords(page: Page) {
  const words = (await page.locator('.lv-page').innerText()).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word))
  expect(words.length, words.join(' ')).toBeLessThanOrEqual(90)
}

test('«Gården» and «Kameraet» in every state, good at every width, and nothing from part two is there', async ({ page, barn }) => {
  test.setTimeout(120_000)
  const look = async (name: string) => {
    await expectFewWords(page)
    await expectGoodPage(page)
    await page.setViewportSize({ width: 844, height: 390 })
    await expectAccessible(page, `${name} on its side`)
    expect((await sideways(page))[0]).toBeLessThanOrEqual(0)
    await page.setViewportSize({ width: 390, height: 844 })
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) })
  }
  const garden = async (camera: string | RegExp, name: string) => {
    await page.goto(`${barn.url}garden`)
    await expect(page.getByRole('link', { name: /^Kameraet/ })).toHaveAccessibleName(camera, inTime)
    await expect(page.getByRole('link', { name: 'Hvem er med Du' })).toBeVisible()
    await look(name)
  }
  await garden('Kameraet Ikke koblet til', 'garden-tomt')
  await page.getByRole('link', { name: /^Kameraet/ }).tap()
  await expect(page.getByRole('heading', { name: 'Kameraet er ikke koblet til.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Koble til kameraet' })).toBeVisible()
  await look('kameraet-tomt')

  await barn.upload(page, '#345', 720)
  await garden('Kameraet Sender', 'garden')
  await expect(page.getByRole('main').getByRole('link')).toHaveText([/^Kameraet/, /^Varsler/, /^Hvem er med/, /^Se en natt/])
  await expect(page.locator('.lv-tabs a')).toHaveText(['Fjøset', 'Natta', 'Gården'])
  await page.getByRole('link', { name: /^Kameraet/ }).tap()
  await expect(page.getByText(/^For \d+ sek siden$/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Koble til på nytt' })).toBeVisible()
  await look('kameraet')

  barn.age(12 * 60)
  await expect(page.getByRole('heading', { name: /^Ingen bilder siden \d\d:\d\d\.$/ })).toBeVisible(inTime)
  await expect(page.getByText('Er kameraet på?')).toBeVisible()
  await expect(page.getByText('Har fjøset nett?')).toBeVisible()
  await look('kameraet-uten-bilder')
  await garden(/^Kameraet Ingen bilder siden \d\d:\d\d$/, 'garden-uten-bilder')

  await page.goto(`${barn.url}kameraet`)
  await expect(shot(page)).toBeVisible()
  barn.silence()
  await expect(page.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible(inTime)
  await look('kameraet-uten-kontakt')
  await garden('Kameraet Får ikke kontakt med Lammevakt', 'garden-uten-kontakt')
})

/** The lowest contrast of any words on the page, by the lightest thing that lies behind them when they are drawn. */
async function lowestContrast(page: Page) {
  const words = await page.evaluate(() => {
    const found: { text: string; colour: string; x: number; y: number; width: number; height: number }[] = []
    const all = document.createTreeWalker(document.querySelector('.lv-page')!, NodeFilter.SHOW_TEXT)
    for (let node = all.nextNode(); node; node = all.nextNode()) {
      if (!node.textContent!.trim()) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const { x, y, width, height } of range.getClientRects()) {
        const top = document.elementFromPoint(x + width / 2, y + height / 2)
        if (width > 2 && height > 2 && top && (top === node.parentElement || top.contains(node))) found.push({ text: node.textContent!, colour: getComputedStyle(node.parentElement!).color, x, y, width, height })
      }
    }
    return found
  })
  const bare = await page.addStyleTag({ content: '*:not(#a#b#c) { color: #0000 !important; transition: none !important; }' })
  const png = (await page.screenshot({ scale: 'css' })).toString('base64')
  await bare.evaluate((style) => (style as Element).remove())
  return page.evaluate(async ([png, words]) => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${png}` })
    await image.decode()
    const pen = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d')!
    pen.drawImage(image, 0, 0)
    const light = ([r, g, b]: number[]) => [r, g, b].map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0)
    return words.map(({ text, colour, x, y, width, height }) => {
      const mine = light(colour.match(/[\d.]+/g)!.map(Number))
      const { data } = pen.getImageData(x, y, Math.max(1, width), Math.max(1, height))
      let worst = Infinity
      for (let i = 0; i < data.length; i += 4) {
        const behind = light([data[i], data[i + 1], data[i + 2]])
        worst = Math.min(worst, (Math.max(mine, behind) + 0.05) / (Math.min(mine, behind) + 0.05))
      }
      return { text, contrast: Math.round(worst * 100) / 100 }
    }).sort((a, b) => a.contrast - b.contrast)[0]
  }, [png, words] as const)
}

test('over an all-white picture every word has a contrast of 4.5:1, also with less transparency and with more contrast, each in its own look', async ({ page, barn }) => {
  test.setTimeout(120_000)
  const media = await page.context().newCDPSession(page)
  const start = Date.now()
  await page.goto(barn.url)
  barn.fill(await barn.draw(page, '#fff', 720), [start - 30_000, start - 20_000, start - 10_000])
  const ten = `${new Date(Math.floor((start - 20_000) / 600_000) * 600_000).toISOString().slice(0, 16)}Z`
  for (const [name, features, behind] of [
    ['plain', [], 'visible'],
    ['less transparency', [{ name: 'prefers-reduced-transparency', value: 'reduce' }], 'hidden'],
    ['more contrast', [{ name: 'prefers-contrast', value: 'more' }], 'hidden'],
  ] as const) {
    await media.send('Emulation.setEmulatedMedia', { features: [...features, { name: 'prefers-reduced-motion', value: 'reduce' }] })
    for (const path of ['', 'kameraet', 'kamera', `natta/${ten}`]) {
      await page.goto(barn.url + path)
      await expect(shot(page).first()).toBeVisible(inTime)
      if (behind === 'visible') await expect(page.locator('.lv-behind'), 'its own copy lies behind the page').toBeVisible()
      else await expect(page.locator('.lv-behind')).toBeHidden()
      await page.waitForTimeout(300)
      const { text, contrast } = await lowestContrast(page)
      expect(contrast, `«${text}» on /${path}, ${name}`).toBeGreaterThanOrEqual(4.5)
    }
  }
  await media.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-contrast', value: 'more' }] })
  await expect(page.locator('.lv-marks .lv-btn').first(), 'a clear edge').toHaveCSS('box-shadow', /rgb\(244, 247, 245\) 0px 0px 0px 2px inset/)
})

test('a tap while one page moves in over another ends the movement and is not lost', async ({ page, barn }) => {
  await page.goto(barn.url)
  await expect(page.getByText('Ingen bilder ennå')).toBeVisible()
  const middleOf = async (name: string) => {
    const { x, y, width, height } = (await page.getByRole('link', { name }).boundingBox())!
    return [x + width / 2, y + height / 2] as const
  }
  const [night, farm] = [await middleOf('Natta'), await middleOf('Gården')]
  await page.addStyleTag({ content: '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 5s !important; }' })
  await page.touchscreen.tap(...night)
  await expect(page).toHaveURL(`${barn.url}natta`)
  await expect.poll(() => page.evaluate(() => !!document.activeViewTransition)).toBe(true)
  await page.touchscreen.tap(...farm)
  await expect(page).toHaveURL(`${barn.url}garden`, { timeout: 2_000 })
})

test('the light along the edge comes when something is stored, never on load, and is gone within 5 seconds', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  await page.goto(barn.url)
  await expect(page.getByText('Kameraet sender')).toBeVisible()
  const light = page.locator('.lv-edge')
  await expect(light).toHaveCount(0)
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  await expect(light).toHaveCount(1, inTime)
  await expect(light).toHaveCSS('pointer-events', 'none')
  await expect(light).toHaveCount(0, { timeout: 5_000 })
  await page.getByRole('button', { name: /^Angre/ }).tap()
  await page.waitForTimeout(1_000)
  await expect(light, 'not for «Angre»').toHaveCount(0)
})

test('how often the pages that ask once do so: the budgets', async ({ page, barn }) => {
  await barn.upload(page, '#345')
  const asked = asksFor(page, '/_serverFn/'), pictures = asksFor(page, '/bilde/')
  for (const [path, times] of [['garden', 2], ['varsler', 1], ['folk', 1], ['folk/inviter', 1], ['folk/pc', 0], ['se-en-natt', 0]] as const) {
    asked.length = 0
    await page.goto(barn.url + path)
    await page.waitForLoadState('networkidle')
    expect(asked, `/${path}`).toHaveLength(times)
    if (path !== 'garden') continue
    await takeUp(page)
    await expect.poll(() => asked.length, 'taken up again').toBe(4)
  }
  expect(pictures, 'none of them shows the barn').toEqual([])
})
