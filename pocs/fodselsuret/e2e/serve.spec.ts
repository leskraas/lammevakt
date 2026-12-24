import { expect } from '@playwright/test'
import { openFarm, test } from './serve'

test.describe('one test after another', () => {
  test.describe.configure({ mode: 'serial' })

  let pid: number

  test('a test opens the list, which starts the database', async ({ page, serve }) => {
    const server = await serve()
    pid = server.pid
    await openFarm(page, server.url)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ingen fødsler i gang')
  })

  test('its server is gone when the next test starts', () => {
    expect(() => process.kill(pid, 0)).toThrow('ESRCH')
  })
})

test('two servers at once each show their own list', async ({ page, browser, serve }) => {
  const phones = [page, await (await browser.newContext({ hasTouch: true })).newPage()]
  const servers = await Promise.all([serve({ SEED: 'A:50' }), serve({ SEED: 'B:40' })])
  for (const [i, name] of ['A', 'B'].entries()) {
    await openFarm(phones[i], servers[i].url)
    await expect(phones[i].getByRole('heading', { level: 2 })).toHaveText(name)
  }
})
