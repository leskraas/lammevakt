import { devices, expect, type Page } from '@playwright/test'
import { expectGoodPage, test } from './barn'

test.use({ userAgent: devices['Pixel 7'].userAgent })

const LONG = 'Kristianmagnusalexander' // no place in it to break the line
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const focused = (page: Page) => page.evaluate(() => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.tagName)

/** Holds every answer to «Hvem er med» until it is told to let them through or to fail them. */
async function holdAnswers(page: Page) {
  let release: (failed: boolean) => void = () => {}
  let held = new Promise<boolean>((resolve) => (release = resolve))
  await page.route('**/_serverFn/**', async (route) => { await held ? await route.abort() : await route.continue() })
  return { end: (how: 'through' | 'failed') => { release(how === 'failed'); held = new Promise((resolve) => (release = resolve)) } }
}

test('«Hvem er med» says that it fetches, that it got no answer, and «Prøv igjen» stays while it tries', async ({ page, barn }) => {
  const answers = await holdAnswers(page)
  await page.goto(`${barn.url}folk`)
  const says = page.getByRole('main').getByRole('status')
  await expect(says).toHaveText('Henter hvem som er med')
  await expectGoodPage(page)
  answers.end('failed')
  await expect(says).toHaveText('Får ikke kontakt med Lammevakt.')
  await expectGoodPage(page)
  await button(page, 'Prøv igjen').tap()
  await expect(button(page, 'Prøver')).toBeFocused()
  await expect(says, 'it does not go blank').toHaveText('Får ikke kontakt med Lammevakt.')
  await page.waitForTimeout(700)
  answers.end('through')
  await expect(page.locator('.lv-row b')).toHaveText(['Ola'])
  await expect(page.getByRole('heading', { level: 1 }), 'the button went, and the focus has a place').toBeFocused()
})

test('the focus stays with who is removed, and each button says that it works', async ({ page, barn, browser }) => {
  const kari = await browser.newContext(), per = await browser.newContext()
  await barn.join(kari.request, 'Kari')
  await barn.join(per.request, 'Per')
  await page.goto(`${barn.url}folk`)
  await expect(button(page, 'Fjern: Kari')).toBeVisible()
  const answers = await holdAnswers(page)
  for (const [name, next, busy] of [['Fjern: Kari', 'Angre: Kari', 'Fjerner'], ['Angre: Kari', 'Fjern: Kari', 'Angrer']]) {
    await button(page, name).focus()
    await page.keyboard.press('Enter')
    const working = page.locator('.lv-row').filter({ hasText: 'Kari' }).getByRole('button')
    await expect(working).toHaveText(busy)
    await expect(working).toBeFocused()
    await expect(working).toHaveCSS('opacity', '0.6')
    await expect(button(page, 'Fjern: Per'), 'a tap on it does nothing yet, and it looks so').toHaveCSS('opacity', '0.6')
    await expect(button(page, 'Fjern: Per')).toHaveAttribute('aria-disabled', 'true')
    await expectGoodPage(page)
    answers.end('through')
    await expect(button(page, next)).toBeVisible()
    expect(await focused(page)).toBe(next)
    await expect(button(page, 'Fjern: Per')).toHaveCSS('opacity', '1')
  }
  await kari.close()
  await per.close()
})

test('a long name breaks instead of lying over the button or ending outside the screen', async ({ page, barn, browser }) => {
  const other = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  await barn.join(other.request, LONG)
  await page.goto(`${barn.url}folk`)
  const row = page.locator('.lv-row').filter({ hasText: LONG })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const [name, remove] = await row.evaluate((row) => {
      const words = document.createRange()
      words.selectNodeContents(row.querySelector('b')!)
      return [words.getBoundingClientRect().right, row.querySelector('button')!.getBoundingClientRect().left]
    })
    expect(name, `at ${width} px`).toBeLessThanOrEqual(remove)
  }

  const hers = await other.newPage()
  const made = hers.waitForResponse((answer) => answer.request().method() === 'POST' && answer.url().includes('/_serverFn/'))
  await hers.goto(`${barn.url}folk/inviter`)
  const [link] = /http[^"]+\/inn#[\w-]{43}/.exec(await (await made).text())!
  const stranger = await (await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })).newPage()
  await stranger.goto(link)
  const heading = stranger.getByRole('heading', { name: `${LONG} vil ha deg med i fjøset.` })
  await expect(heading).toBeVisible()
  expect(await heading.evaluate((heading) => heading.scrollWidth - heading.clientWidth), 'the heading').toBeLessThanOrEqual(0)
  await expectGoodPage(stranger)
  await stranger.context().close()
  await other.close()
})

test('the QR code is at most 236 px, and is seen whole at once on a phone on its side', async ({ page, barn }) => {
  await page.goto(`${barn.url}folk/inviter`)
  const code = page.locator('.ac-qr:not(.ac-empty)')
  await expect(code).toBeVisible()
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await code.evaluate((code) => code.scrollIntoView({ block: 'center' }))
    await expect(code.locator('svg'), `${width} × ${height}`).toBeInViewport({ ratio: 1 })
    const [box, room] = await code.evaluate((code) => [code.getBoundingClientRect(), code.closest('.lv-main-part')!.getBoundingClientRect()].map(({ width, height }) => ({ width, height })))
    expect(box.width).toBeLessThanOrEqual(236)
    expect(box.height, 'with its white edge, above where the list fades').toBeLessThanOrEqual(room.height - 16)
  }
})
