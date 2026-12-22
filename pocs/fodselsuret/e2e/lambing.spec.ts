import { expect, type Page, type Request } from '@playwright/test'
import { openFarm, test } from './serve'

const lambing = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const names = (page: Page) => page.getByRole('heading', { level: 2 })
const count = (page: Page) => page.getByRole('heading', { level: 1 })

test('the farmer starts lambings, sees their clocks and ends them, on two phones', async ({ page, browser, playwright, serve }) => {
  const { url } = await serve(4115, { SEED: 'Søye 2417:130' })
  const requests: Request[] = []
  page.on('request', (request) => request.url().includes('/_serverFn/') && requests.push(request))
  const saves = () => requests.filter((request) => request.method() === 'POST')
  const field = page.getByLabel('Søye eller binge')
  const startButton = page.getByRole('button', { name: 'Fødsel i gang' })

  await test.step('the straining clock states the time and the limit', async () => {
    await page.clock.install()
    await openFarm(page, url)
    await expect(count(page)).toHaveText('1 fødsel i gang')
    const seeded = lambing(page, 'Søye 2417')
    await expect(seeded).toContainText('10 min over 2 timer')
    await expect(seeded).toContainText('Pressveer i 2 t 10 min')
    await expect(seeded).toContainText('Grense 2–3 timer')
    await page.clock.fastForward('01:00')
    await expect(seeded, 'the clock runs').toContainText('11 min over 2 timer')
    await expect(seeded).toContainText('Pressveer i 2 t 11 min')
    await expect(page.locator('body')).not.toContainText(/hjelp|ring |bør/i)
  })

  await test.step('a start that fails shows no clock and keeps the name', async () => {
    await page.route('**/_serverFn/**', (route) => route.abort())
    await field.fill('Binge 3')
    await startButton.tap()
    await expect(startButton).toHaveAttribute('aria-disabled', 'false')
    await expect(field).toHaveValue('Binge 3')
    await expect(names(page)).toHaveText(['Søye 2417'])
    await page.unroute('**/_serverFn/**')
  })

  await test.step('a started lambing is there when the server has answered, and after a reload, without the code', async () => {
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route('**/_serverFn/**', async (route) => {
      await held
      await route.continue()
    })
    const before = saves().length
    await startButton.tap()
    await expect(startButton, 'the button shows it is busy').toHaveAttribute('aria-disabled', 'true')
    await startButton.tap({ force: true })
    await expect(names(page)).toHaveText(['Søye 2417'])
    answer()
    await expect(lambing(page, 'Binge 3')).toContainText('2 t igjen til 2 timer')
    await expect(field).toHaveValue('')
    expect(saves().length - before, 'two taps start one lambing').toBe(1)
    await page.unroute('**/_serverFn/**')
    await page.reload()
    await expect(names(page)).toHaveText(['Søye 2417', 'Binge 3'])
    await expect(page.getByLabel('Gårdskode')).toBeHidden()
  })

  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await test.step('a second phone shows the same lambings', async () => {
    await openFarm(other, url)
    await expect(names(other)).toHaveText(['Søye 2417', 'Binge 3'])
  })

  await test.step('«Ferdig» ends the lambing on both phones', async () => {
    await page.clock.fastForward(700) // taps on the list wait 600 ms after it changes
    await lambing(page, 'Søye 2417').getByRole('button', { name: 'Ferdig' }).tap()
    await expect(page.getByRole('listitem').filter({ hasText: /^Søye 2417 ferdig \d\d:\d\d$/ }), 'its line takes the focus').toBeFocused()
    await expect(count(page)).toHaveText('1 fødsel i gang')
    for (const phone of [page, other]) {
      await phone.reload()
      await expect(names(phone)).toHaveText(['Binge 3'])
      await expect(phone.getByText('Søye 2417')).toBeHidden()
    }
  })

  await test.step('without the code, no page or request gives lambings or changes them', async () => {
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) // the list's own request
    await expect.poll(() => requests.at(-1)?.method()).toBe('GET')
    const list = requests.at(-1)!
    const start = saves().find((request) => request.postData()?.includes('Binge 3'))!
    const finish = saves().at(-1)!
    // «Ferdig» for the lambing that is still going on, which is number 2
    const sent = [[list], [start], [finish, finish.postData()!.replace('"s":1}', '"s":2}')]] as [Request, string?][]
    const ask = async (request: Request, data = request.postData() ?? undefined, cookie = '') => {
      const { cookie: _, 'content-length': __, ...headers } = await request.allHeaders()
      const phone = await playwright.request.newContext()
      return phone.fetch(request.url(), { method: request.method(), headers: { ...headers, cookie }, data })
    }
    const nobody = await playwright.request.newContext()
    expect(await (await nobody.get(url)).text()).not.toContain('Binge 3')
    for (const cookie of ['', `fodselsuret=${'0'.repeat(64)}`])
      for (const [request, data] of sent) {
        const answer = await ask(request, data, cookie)
        expect(await answer.text()).not.toMatch(/Binge 3|startedAt/)
        expect(answer.status()).toBe(request === list ? 200 : 401)
      }
    await page.reload()
    await expect(names(page)).toHaveText(['Binge 3'])

    const { cookie } = await list.allHeaders()
    expect((await ask(...sent[2], cookie)).status(), 'the same request with the code does end it').toBe(200)
    await page.reload()
    await expect(count(page)).toHaveText('Ingen fødsler i gang')
  })
})
