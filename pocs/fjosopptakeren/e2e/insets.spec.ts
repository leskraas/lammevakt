import { expect, type Page } from '@playwright/test'
import { test } from './barn'

/** What the status bar, the notch and the home indicator of an iPhone take of the screen. The app draws behind them (`viewport-fit=cover`), and only a browser that is told so has them. */
const PHONES = [
  { width: 390, height: 844, insets: { top: 59, right: 0, bottom: 34, left: 0 } },
  { width: 844, height: 390, insets: { top: 0, right: 59, bottom: 21, left: 59 } },
]

/** Everything above and below what scrolls stands inside the safe area, and so does the first line of what scrolls. */
async function expectSafe(page: Page, what: string) {
  const phone = await page.context().newCDPSession(page)
  for (const { width, height, insets } of PHONES) {
    await page.setViewportSize({ width, height })
    await phone.send('Emulation.setSafeAreaInsetsOverride', { insets })
    const outside = () => page.evaluate(({ top, right, bottom, left }) => {
      const found = [...document.querySelectorAll('.lv-head > *, .lv-main-part, .lv-body, .lv-foot > *, .lv-note, .lv-tabs > *')].filter((part) => part.checkVisibility() && !part.matches('.heard'))
      const beyond = found.filter((part) => {
        const box = part.getBoundingClientRect()
        const page = part.closest('.lv-page')!
        const low = part.matches('.lv-body') || page.scrollHeight > page.clientHeight ? 0 : box.bottom // what scrolls may be longer than the screen
        return box.height > 0 && (box.top < top - 0.5 || box.left < left - 0.5 || box.right > innerWidth - right + 0.5 || low > innerHeight - bottom + 0.5)
      })
      return { looked: found.length > 1, beyond: beyond.map((part) => `${part.className || part.tagName}: ${part.textContent!.slice(0, 40)}`) }
    }, insets)
    await expect.poll(outside, `${what} at ${width} × ${height}`).toEqual({ looked: true, beyond: [] })
  }
  await phone.detach()
}

test('no page has anything behind the status bar, the notch or the home indicator', async ({ page, barn, browser }) => {
  test.setTimeout(60_000)
  for (const [path, says] of [['', 'Fjøset'], ['garden', 'Gården'], ['folk', 'Hvem er med'], ['folk/inviter', 'Send lenke i stedet'], ['folk/pc', 'Gården'], ['slipp-inn', 'Lammevakt'], ['kamera', 'Kameraet'], ['se-en-natt', 'Tegnet eksempel']]) {
    await page.goto(barn.url + path)
    await expect(page.getByText(says).first()).toBeVisible()
    await expectSafe(page, `/${path}`)
  }
  const stranger = await (await browser.newContext({ isMobile: true, hasTouch: true })).newPage()
  await stranger.goto(barn.url)
  await expect(stranger.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
  await expectSafe(stranger, 'the way in')
  await stranger.context().close()
})

test.describe('when nobody can say who is in', () => {
  test.use({ databaseUrl: 'postgres://made-up@127.0.0.1:1/none' })
  test('the page that says so keeps inside too', async ({ browser, barn }) => {
    const phone = await browser.newContext({ isMobile: true, hasTouch: true })
    await phone.addCookies([{ name: 'lammevakt', value: 'a'.repeat(43), url: barn.url }])
    const page = await phone.newPage()
    await page.goto(barn.url)
    await expect(page.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible()
    await expectSafe(page, 'no answer')
    await phone.close()
  })
})
