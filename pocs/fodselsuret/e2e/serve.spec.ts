import { expect } from '@playwright/test'
import { openFarm, test } from './serve'

test.describe.configure({ mode: 'serial' })

let pid: number

test('a test opens the list, which starts the database', async ({ page, serve }) => {
  const server = await serve(4137)
  pid = server.pid
  await openFarm(page, server.url)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ingen fødsler i gang')
})

test('its server is gone when the next test starts', () => {
  expect(() => process.kill(pid, 0)).toThrow('ESRCH')
})
