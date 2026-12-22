import { spawn } from 'node:child_process'
import { expect, test as base, type Page } from '@playwright/test'

export const CODE = 'lam-eksempel'

type Settings = { FARM_CODE?: string; DATABASE_URL?: string; SEED?: string }

/** Runs the built app, by default with a farm code and a local database, and keeps what it logs. */
export const test = base.extend<{ serve: (port: number, settings?: Settings) => Promise<{ url: string; log: () => string }> }>({
  serve: async ({ request }, use) => {
    const stops: (() => void)[] = []
    await use(async (port, settings) => {
      const env = { ...process.env, FARM_CODE: CODE, DATABASE_URL: 'memory', SEED: '', ...settings, HOST: '127.0.0.1', PORT: String(port) }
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

export async function openFarm(page: Page, url: string) {
  await page.goto(url)
  await page.getByLabel('Gårdskode').fill(CODE)
  await page.getByRole('button', { name: 'Åpne' }).tap()
}
