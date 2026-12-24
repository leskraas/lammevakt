import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { type Browser, expect, test as base, type Page, type Route } from '@playwright/test'

export const CODE = 'lam-eksempel'

type Settings = { FARM_CODE?: string; DATABASE_URL?: string; SEED?: string }

/** Runs the built app on a free port, by default with a farm code and a local database, and keeps what it logs. */
export const test = base.extend<{ serve: (settings?: Settings) => Promise<{ url: string; pid: number; log: () => string }> }>({
  serve: async ({ request }, use) => {
    const stops: (() => Promise<unknown>)[] = []
    await use(async (settings) => {
      const env = { ...process.env, FARM_CODE: CODE, DATABASE_URL: 'memory', SEED: '', ...settings, HOST: '127.0.0.1', PORT: '0', TEST: '' } // with TEST set it does not log its address
      const server = spawn(process.execPath, ['.output/server/index.mjs'], { env })
      const gone = once(server, 'exit')
      stops.push(() => {
        server.kill('SIGKILL') // on SIGTERM it stops answering, but the database in memory keeps the process running for a while
        return gone
      })
      let log = ''
      for (const out of [server.stdout, server.stderr]) out.on('data', (text) => (log += text))
      const address = /Listening on: (\S+)\n/
      await expect.poll(() => log, { message: 'our server is up' }).toMatch(address)
      const url = log.match(address)![1]
      await request.get(url) // the first answer takes longer, and no test should wait for that
      return { url, pid: server.pid!, log: () => log }
    })
    await Promise.all(stops.map((stop) => stop()))
  },
})

/** The server gets the change, but the phone never gets an answer. */
export const loseAnswer = async (route: Route) => {
  if (route.request().method() === 'POST') await route.fetch()
  await route.abort()
}

export async function openFarm(page: Page, url: string) {
  await page.goto(url)
  await page.getByLabel('Gårdskode').fill(CODE)
  await page.getByRole('button', { name: 'Åpne' }).tap()
}

/** A second phone. */
export async function openOther(browser: Browser, url: string) {
  const other = await (await browser.newContext({ hasTouch: true })).newPage()
  await openFarm(other, url)
  return other
}

/** Taps wait 600 ms after the list changes. */
export const settle = (page: Page) => page.waitForTimeout(700)

/** The next tap acts as if it was some minutes ago. */
export const tapEarlier = (page: Page, minutes: number) =>
  page.evaluate((ms) => {
    const now = Date.now
    const early = () => {
      let asked = 0 // the page first asks whether it is too soon after a change, and then for the time of the tap
      Date.now = () => now() - (asked++ ? ms : 0)
      setTimeout(() => (Date.now = now))
    }
    document.addEventListener('click', early, { capture: true, once: true })
  }, minutes * 60_000)
