import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test as plain, type Page } from '@playwright/test'
import { expectGoodPage, test } from './barn'

const SHOTS = process.env.SHOTS
const NOT_YET = 'Lammevakt leter ikke etter lam ennå.'

/** Plays the eight steps by their buttons, and checks each: what it says, that it is marked as drawn, and the look at four widths. */
async function playNight(page: Page, check: (page: Page) => Promise<void>) {
  const tap = (name: string | RegExp) => page.getByRole('button', { name }).last().tap()
  async function step(number: number, says: string) {
    await expect(page.getByRole('status').filter({ hasText: `Steg ${number} av 8. ${says}` })).toHaveCount(1)
    await expect(page.locator('.lv-layer'), 'the last step is gone').toHaveCount(1)
    await expect(page.getByText('Tegnet eksempel')).toBeVisible()
    await expect(page.getByText(NOT_YET)).toBeVisible()
    await check(page)
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `natt-${number}.png`), animations: 'disabled' })
  }
  await step(1, 'Hun er urolig.')
  await tap('La natta gå')
  await step(2, 'Lamminga er i gang.')
  await expect(page.getByText('7 min med pressveer')).toBeVisible()
  await tap('Stemmer ikke')
  await expect(page.getByText('Tatt tilbake i eksempelet')).toBeVisible()
  await tap('Angre')
  await expect(page.getByText('Tatt tilbake i eksempelet')).toHaveCount(0)
  await tap('La natta gå')
  await step(3, 'Vannblæra er kommet.')
  await expect(page.getByText('18 min igjen til 30 min')).toBeVisible()
  await tap('La natta gå')
  await step(4, 'Varsel: Nytt lam i fjøset. Kom mellom 03:13 og 03:14.')
  await tap(/Nytt lam i fjøset/)
  await step(5, 'Et lam er født.')
  await expect(page.getByText('58 min igjen til 1 time')).toBeVisible()
  await tap('Jeg tar den')
  await expect(page.getByText('Du tar den')).toBeVisible()
  await expect(page.getByText('Svarte 03:16')).toBeVisible()
  await check(page)
  await tap('La natta gå')
  await step(6, 'Varsel: 10 min igjen til 1 time.')
  await tap(/10 min igjen til 1 time/)
  await step(7, 'Ett lam så langt.')
  await expect(page.getByText('4 min over 1 time')).toBeVisible()
  await tap('Lam 2 født nå')
  await step(8, 'God morgen. Slik kan ei natt bli.')
}

test('«Se en natt» on Gården plays the eight steps, asks the server for nothing and goes back', async ({ page, barn }) => {
  test.slow() // nine looks at four widths each
  await page.goto(`${barn.url}garden`)
  await page.getByRole('link', { name: /Se en natt/ }).tap()
  await expect(page).toHaveURL(`${barn.url}se-en-natt`)
  await page.waitForLoadState('networkidle')
  const asked: string[] = []
  page.on('request', (request) => { if (!request.url().startsWith('data:')) asked.push(request.url()) })
  await playNight(page, expectGoodPage)
  expect(asked, 'the example stores nothing and alerts no phone').toEqual([])
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.getItem('bli-med')]), 'nor on the phone').toEqual([0, null])
  await page.getByRole('button', { name: 'Se den igjen' }).tap()
  await expect(page.getByRole('heading', { name: 'Hun er urolig.' })).toBeVisible()
  await page.getByRole('button', { name: 'Avslutt' }).last().tap()
  await expect(page).toHaveURL(`${barn.url}garden`)

  await page.goto('about:blank')
  await page.goto(`${barn.url}se-en-natt`)
  await page.getByRole('button', { name: 'Avslutt' }).tap()
  await expect(page, 'opened by its address there is nothing to go back to').toHaveURL(`${barn.url}garden`)
})

plain('the example night as one file asks for nothing', async ({ page }) => {
  const folder = plain.info().outputPath('file')
  execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'one-file.config.ts', '--outDir', folder, '--logLevel', 'error'])
  const html = readFileSync(join(folder, 'lammevakt.html'), 'utf8')
  const asked: string[] = []
  page.on('request', (request) => { if (!/^(data|blob):/.test(request.url())) asked.push(request.url()) })
  await page.setContent(html)
  await page.getByRole('button', { name: 'Se en natt' }).tap()
  await playNight(page, async () => {})
  await page.getByRole('button', { name: 'Ferdig' }).tap()
  await expect(page.getByRole('heading', { name: 'Et lam kommer, og telefonen sier fra.' })).toBeVisible()
  expect(asked).toEqual([])
})
