import { createHmac, scryptSync } from 'node:crypto'
import { expect } from '@playwright/test'
import { CODE, openFarm, test } from './serve'

test("the farm's code opens the app once per phone, and nothing else does", async ({ page, browser, playwright, serve }) => {
  const { url } = await serve(4112, { FARM_CODE: ` ${CODE}\n` }) // as pasted into a settings page: the spaces around it don't count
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
    await expect(heading, 'the focus moves on from the code').toBeFocused()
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
    expect(key, 'made slowly, so the code cannot be guessed fast from it').toBe(scryptSync(CODE, 'fodselsuret memory', 32).toString('hex'))
    const nobody = await ask()
    const fast = createHmac('sha256', CODE).update('fodselsuret').digest('hex') // what phones got before #103
    const fromCode = scryptSync(CODE, 'fodselsuret', 32).toString('hex') // before #118: a stranger could make it from a guessed code, past the count
    for (const stranger of [nobody, await ask(`${name}=${fast}`), await ask(`${name}=${fromCode}`), await ask(`${name}=${'0'.repeat(key.length)}`), await ask(`${name}=1`)]) {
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
  const { url, log } = await serve(4113, { FARM_CODE: 'for-kort' })
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text()))

  await page.goto(url)
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  const again = page.getByRole('button', { name: 'Prøv igjen' })
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/_serverFn/**', async (route) => {
    await held
    await route.continue()
  })
  await again.tap()
  await expect(again).toHaveAttribute('aria-disabled', 'true')
  await expect(again, 'it shows that it is asking').toHaveCSS('background-color', 'rgb(58, 68, 59)')
  await expect(again).toHaveCSS('background-image', 'none')
  answer()
  await expect(again).toHaveAttribute('aria-disabled', 'false')
  await page.unroute('**/_serverFn/**')
  await expect.poll(() => log().split('FARM_CODE').length).toBeGreaterThan(3) // up, opened, tried again
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Prøv igjen' }).tap()
  await page.waitForTimeout(200)
  await expect(page.getByText('Ingen kontakt.'), 'the page is still there without a network').toBeVisible()
  expect((await Promise.all(answers)).join()).toContain('Ingen kontakt.')
  expect((await Promise.all(answers)).join()).not.toMatch(/FARM_CODE|at least 10/)
})

test('when the database fails, the page says so and only the log says why', async ({ page, serve }) => {
  const address = 'postgres://someone:made-up@127.0.0.1:1/nowhere'
  const { url, log } = await serve(4114, { DATABASE_URL: address })
  const answers: Promise<string>[] = []
  page.on('response', (answer) => answers.push(answer.text()))

  await openFarm(page, url)
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Gårdskode'), 'without the count nobody new gets in').toBeVisible()
  await page.context().addCookies([{ name: 'fodselsuret', value: scryptSync(CODE, `fodselsuret ${address}`, 32).toString('hex'), url }])
  await page.reload()
  await expect(page.getByText('Ingen kontakt.'), 'a phone let in before').toBeVisible()
  expect(log()).toContain('NeonDbError')
  expect((await Promise.all(answers.map((answer) => answer.catch(() => '')))).join()).not.toMatch(/Neon|made-up|connecting/)
})

test('a database address pasted with something around it never reaches the log', async ({ page, serve }) => {
  const { url, log } = await serve(4120, { DATABASE_URL: "psql 'postgresql://someone:made-up@db.example/farm'" })
  await page.goto(url)
  await expect(page.getByText('Ingen kontakt.')).toBeVisible()
  expect(log()).toContain('DATABASE_URL must be set')
  expect(log()).not.toContain('made-up')
})

test('without a database address, no login says whether a code is right', async ({ request, serve }) => {
  const { url, log } = await serve(4145, { DATABASE_URL: '' })
  for (const code of ['feil-kode-01', CODE]) {
    const answer = await request.get(url, { headers: { cookie: `fodselsuret=${scryptSync(code, 'fodselsuret ', 32).toString('hex')}` } })
    expect(answer.status(), code).toBe(500)
    expect(await answer.text()).toContain('Ingen kontakt.')
  }
  expect(log()).toContain('DATABASE_URL must be set')
})
