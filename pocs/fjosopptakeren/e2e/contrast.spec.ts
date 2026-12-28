import { expect, type Page } from '@playwright/test'
import { expectReadable, test, type Barn } from './barn'

/** Criterion 11 of #201: text keeps 4.5:1 over an all-white picture, and over the drawn ones. */
async function readable(page: Page, when: string) {
  for (const [width, height] of [[1440, 900], [844, 390], [195, 844], [320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const scroll = (to: number) => page.evaluate((to) => { for (const list of document.querySelectorAll('.lv-main-part, .lv-page')) list.scrollTop = to }, to)
    await scroll(0)
    await expectReadable(page, `${when} at ${width} × ${height}`)
    await scroll(10_000)
    await expectReadable(page, `${when} at ${width} × ${height}, at the end`)
  }
}

async function white(page: Page, barn: Barn) {
  const blank = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, 1280, 720)
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  barn.send(Buffer.from(blank, 'base64'))
}

test('over an all-white picture, new and old', async ({ page, barn }) => {
  test.setTimeout(150_000)
  await page.goto(barn.url)
  await white(page, barn)
  await expect(page.getByRole('img', { name: /bilde fra fjøset/ })).toBeVisible({ timeout: 10_000 })
  await readable(page, 'Fjøset')
  const at = (await barn.receivedAt()).toISOString()
  for (const path of ['kameraet', 'kamera', 'natta', `natta/${at.slice(0, 15)}0Z`]) {
    await page.goto(barn.url + path)
    await expect(page.getByRole('img', { name: /bilde/i }).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await readable(page, path)
  }
  await page.goto(barn.url)
  barn.age(11 * 60)
  await expect(page.getByText(/^Gammelt bilde/)).toBeVisible({ timeout: 10_000 })
  await readable(page, 'an old picture')
})

test('a mark that waits, over an all-white picture that has just come', async ({ page, barn }) => {
  test.setTimeout(90_000)
  await page.goto(barn.url)
  await page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  await expect(page.locator('.lv-failed')).toBeVisible()
  await white(page, barn)
  await expect(page.getByRole('img', { name: /^Siste bilde fra fjøset/ })).toBeVisible({ timeout: 10_000 })
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(({ playState, effect }) => playState === 'running' && effect?.getTiming().iterations !== Infinity).length), 'the strip has come in').toBe(0)
  await readable(page, 'a mark that waits')
})

test('over the drawn pictures: the way in, and every step of the night', async ({ page, barn, browser }) => {
  test.setTimeout(120_000)
  const stranger = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
  await stranger.goto(barn.url)
  await expect(stranger.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
  await readable(stranger, 'the way in')
  await stranger.goto('about:blank') // else only what is after # changes
  await stranger.goto(await barn.invite())
  await expect(stranger.getByLabel('Hva heter du?')).toBeVisible()
  await readable(stranger, 'an invitation')
  await stranger.context().close()

  await page.goto(`${barn.url}se-en-natt`)
  const next = ['La natta gå', 'La natta gå', 'La natta gå', /Nytt lam i fjøset/, 'La natta gå', /10 min igjen til 1 time/, 'Lam 2 født nå']
  for (let step = 1; step <= 8; step++) {
    await expect(page.getByRole('status').filter({ hasText: `Steg ${step} av 8.` })).toHaveCount(1)
    await expect(page.locator('.lv-layer')).toHaveCount(1)
    await page.waitForTimeout(600) // what comes in has come
    await readable(page, `step ${step}`)
    if (step === 5) await page.getByRole('button', { name: 'Jeg tar den' }).tap()
    if (step < 8) await page.getByRole('button', { name: next[step - 1] }).last().tap()
  }
})
