import { spawn } from 'node:child_process'
import { expect, test as base } from '@playwright/test'

const CODE = 'lam-eksempel'

/** Runs the built app with a farm code, and keeps what it logs. */
const test = base.extend<{ serve: (farmCode: string, port: number) => Promise<{ url: string; log: () => string }> }>({
  serve: async ({ request }, use) => {
    const stops: (() => void)[] = []
    await use(async (farmCode, port) => {
      const env = { ...process.env, FARM_CODE: farmCode, HOST: '127.0.0.1', PORT: String(port) }
      const server = spawn(process.execPath, ['.output/server/index.mjs'], { env })
      stops.push(() => server.kill())
      let log = ''
      for (const out of [server.stdout, server.stderr]) out.on('data', (text) => (log += text))
      const url = `http://127.0.0.1:${port}/`
      await expect.poll(() => request.get(url).then(() => server.exitCode, () => 'no answer'), { message: 'our server is up' }).toBeNull()
      return { url, log: () => log }
    })
    for (const stop of stops) stop()
  },
})

test("the farm's code opens the app once per phone, and nothing else does", async ({ page, browser, playwright, serve }) => {
  const { url } = await serve(` ${CODE}\n`, 4112) // as pasted into a settings page: the spaces around it don't count
  const field = page.getByLabel('Gårdskode')
  const heading = page.getByRole('heading', { level: 1 })
  const listed = page.waitForRequest((request) => request.method() === 'GET' && request.url().includes('/_serverFn/'))

  await test.step('while the code is checked, the button shows it and another tap sends nothing', async () => {
    let sent = 0
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route('**/_serverFn/**', async (route) => {
      if (route.request().method() === 'POST') sent++
      await held
      await route.continue()
    })
    await page.goto(url)
    await field.fill('feil')
    const button = page.getByRole('button', { name: 'Åpne' })
    await button.tap()
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(field).not.toBeEditable()
    await button.tap({ force: true }) // a plain tap() waits until the button is enabled
    await page.waitForTimeout(200)
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    answer()
    await expect(button).toHaveAttribute('aria-disabled', 'false')
    expect(sent).toBe(1)
    await page.unroute('**/_serverFn/**')
  })

  await test.step('a wrong code opens nothing', async () => {
    await expect(page.getByText('Feil kode. Prøv igjen.')).toBeVisible()
    await expect(field).toHaveValue('feil')
    await expect(field).toBeFocused()
    await expect(heading).toHaveText('Fødselsuret')
  })

  await test.step('the right code opens the app, also after a reload', async () => {
    await field.fill(CODE)
    await page.getByRole('button', { name: 'Åpne' }).tap()
    await expect(heading).toHaveText('Ingen fødsler i gang')
    await page.reload()
    await expect(heading).toHaveText('Ingen fødsler i gang')
    await expect(field).toBeHidden()
    const [session] = await page.context().cookies()
    expect(session.expires, 'kept after the browser is closed').toBeGreaterThan(Date.now() / 1000 + 300 * 86_400)
  })

  await test.step('without the code, no page or request gives the list', async () => {
    const list = await listed
    const { cookie: session, ...headers } = await list.allHeaders()
    const [name, key] = session.split('=')
    const ask = async (cookie = '') => {
      const phone = await playwright.request.newContext({ extraHTTPHeaders: { cookie } })
      return { page: await (await phone.get(url)).text(), list: await (await phone.get(list.url(), { headers })).text() }
    }
    const farm = await ask(session)
    expect(farm.page).toContain('Ingen fødsler i gang')
    const nobody = await ask()
    for (const stranger of [nobody, await ask(`${name}=${'0'.repeat(key.length)}`), await ask(`${name}=1`)]) {
      expect(stranger.page).toContain('Gårdskode')
      expect(stranger.page).not.toContain('Ingen fødsler i gang')
      expect(stranger.list).toBe(nobody.list)
      expect(stranger.list).not.toBe(farm.list)
    }
    const other = await (await browser.newContext()).newPage()
    await other.goto(`${url}enhver/side`)
    await expect(other.getByLabel('Gårdskode')).toBeVisible()
  })
})

test('when the server fails, the page says so and only the log says why', async ({ page, serve }) => {
  const { url, log } = await serve('for-kort', 4113)
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text()))

  await page.goto(url)
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect.poll(() => log().split('FARM_CODE').length).toBeGreaterThan(3) // up, opened, tried again
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await page.waitForTimeout(200)
  await expect(page.getByText('Ingen kontakt.'), 'the page is still there without a network').toBeVisible()
  expect((await Promise.all(answers)).join()).toContain('Ingen kontakt.')
  expect((await Promise.all(answers)).join()).not.toMatch(/FARM_CODE|at least 10/)
})
