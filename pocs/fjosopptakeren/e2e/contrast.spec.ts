import { expect, type Page } from '@playwright/test'
import { expectAccessible, expectReadable, test, type Barn } from './barn'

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
  for (const path of ['kameraet', 'kamera', 'kamera/pc', 'natta', `natta/${at.slice(0, 15)}0Z`]) {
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

for (const [setting, value] of [['prefers-reduced-transparency', 'reduce'], ['prefers-contrast', 'more'], ['prefers-reduced-motion', 'reduce']]) {
  test(`with ${setting}, over an all-white picture`, async ({ page, barn }) => {
    test.setTimeout(90_000)
    await (await page.context().newCDPSession(page)).send('Emulation.setEmulatedMedia', { features: [{ name: setting, value }] })
    await page.goto(barn.url)
    await white(page, barn)
    await expect(page.getByRole('img', { name: /bilde fra fjøset/ })).toBeVisible({ timeout: 10_000 })
    await page.getByRole('button', { name: 'Lam født nå' }).tap()
    await expect(page.locator('.lv-edge')).toBeAttached({ timeout: 12_000 })
    const isSeen = await page.evaluate(() => ['.lv-behind', '.lv-edge'].map((light) => document.querySelector(light)!.checkVisibility()))
    expect(isSeen, 'the picture’s copy behind the page, and the light round it').toEqual(setting === 'prefers-reduced-motion' ? [true, true] : [false, false])
    await readable(page, setting)
    await expectAccessible(page, setting)
  })
}

test('the light round the edge leaves every word readable while it shines, wherever its colours are', async ({ page, barn }) => {
  test.setTimeout(150_000)
  await page.goto(barn.url)
  await white(page, barn)
  await expect(page.getByRole('img', { name: /bilde fra fjøset/ })).toBeVisible({ timeout: 10_000 })
  const lit = async (when: string) => {
    for (const [width, height] of [[390, 844], [320, 568], [844, 390]]) {
      await page.setViewportSize({ width, height })
      for (const turn of [0, 60, 120, 180, 240, 300]) {
        await expectReadable(page, `${when} at ${width} × ${height}, turned ${turn}°`, `.lv-edge { animation: none !important; opacity: 1 !important } .lv-edge b::before { animation: none !important; transform: rotate(${turn}deg) }`)
      }
    }
  }
  // The app's own light, held on the page: it is there for 2.4 seconds.
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div class="lv-edge"><i><b></b></i><i><b></b></i><i><b></b></i></div>'))
  await lit('Fjøset')

  await page.goto(`${barn.url}se-en-natt`)
  for (const next of ['La natta gå', 'La natta gå', 'La natta gå', /Nytt lam i fjøset/]) await page.getByRole('button', { name: next }).last().tap()
  await expect(page.getByRole('status').filter({ hasText: 'Steg 5 av 8.' })).toHaveCount(1)
  await expect(page.locator('.lv-layer')).toHaveCount(1)
  await expect(page.locator('.lv-edge')).toBeAttached()
  await lit('step 5')
})

test('a mark that waits, over an all-white picture that has just come', async ({ page, barn }) => {
  test.setTimeout(90_000)
  await page.goto(barn.url)
  await page.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  await expect(page.locator('.lv-failed')).toBeVisible()
  await white(page, barn)
  await expect(page.getByRole('img', { name: /^Siste bilde fra fjøset/ })).toBeVisible({ timeout: 10_000 })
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
