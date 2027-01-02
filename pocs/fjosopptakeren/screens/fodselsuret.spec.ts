import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { browserWith, DEVICES, NOW, open, shoot, stillServer } from './screens'

const APP = 'http://fodselsuret.localhost'
const CODE = 'lam-eksempel'
/** Minutes since each step: two under way, one of them past its limit, and two finished. */
const SEED = 'Søye 2417:130,Binge 3:132:85:62:18,Søye 2388:400:310:290:255/230,Søye 2291:1700:1650:1640/1600'

/** Fødselsuret from `pocs/fodselsuret`, until it moves into Lammevakt (#202). Gives the port it is at. */
const test = base.extend<{ serve: (seed: string) => Promise<number> }>({
  serve: async ({}, use, info) => {
    const clock = info.outputPath('clock')
    writeFileSync(clock, NOW)
    const stops: (() => Promise<unknown>)[] = []
    await use(async (seed) => {
      const env = { ...process.env, NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(stillServer(clock))}`, FARM_CODE: CODE, DATABASE_URL: 'memory', SEED: seed, HOST: '127.0.0.1', PORT: '0', TEST: '' }
      const server = spawn(process.execPath, ['.output/server/index.mjs'], { env, cwd: '../fodselsuret' })
      const gone = once(server, 'exit')
      stops.push(() => (server.kill('SIGKILL'), gone))
      let log = ''
      for (const out of [server.stdout, server.stderr]) out.on('data', (text) => (log += text))
      const address = /Listening on: http:\/\/\S+:(\d+)/
      await expect.poll(() => log, { message: 'Fødselsuret is up' }).toMatch(address)
      return Number(address.exec(log)![1])
    })
    await Promise.all(stops.map((stop) => stop()))
  },
})

async function letIn(page: Page, code = CODE) {
  await page.getByLabel('Gårdskode').fill(code)
  await page.getByRole('button', { name: 'Åpne' }).click()
}

/** Opens what a link leads to. A tap would do nothing: the list takes none until its clock has moved 600 ms, and here it stands still. */
const follow = async (page: Page, name: string | RegExp) => page.goto(new URL((await page.getByRole('link', { name }).getAttribute('href'))!, APP).href)

for (const device of DEVICES) {
  test(`Fødselsuret, ${device}`, async ({ serve }) => {
    const app = 'fodselsuret' as const
    const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible()
    for (const seed of [SEED, '']) {
      const browser = await browserWith({ 'fodselsuret.localhost:80': await serve(seed) })
      try {
        const page = await (await open(browser, device)).newPage()
        await page.goto(APP)
        if (seed) {
          await see(page, 'Gårdskode')
          await shoot(page, 'fodselsuret-kode', 'full', { app, go: { Åpne: 'fodselsuret' } })
          await letIn(page, 'feil-kode')
          await see(page, 'Feil kode. Prøv igjen.')
          await shoot(page, 'fodselsuret-kode', 'feil', { app, go: { Åpne: 'fodselsuret' } })
        }
        await letIn(page)
        await see(page, seed ? 'Søye 2417' : 'Ingen fødsler i gang')
        await page.goto(APP) // as it opens for a phone that is in
        if (seed) await see(page, 'over 2 timer')
        await shoot(page, 'fodselsuret', seed ? 'full' : 'tom', { app })
        if (seed) {
          await follow(page, 'Endre, Binge 3')
          await see(page, 'Steg')
          await shoot(page, 'fodselsuret-fodsel', 'full', { app })
        }
        await page.goto(`${APP}/ferdige`)
        await see(page, seed ? 'Søye 2388' : 'Ingen ferdige fødsler ennå.')
        await shoot(page, 'fodselsuret-ferdige', seed ? 'full' : 'tom', { app })
        if (seed) {
          await follow(page, /Søye 2388/)
          await see(page, 'Steg')
          await shoot(page, 'fodselsuret-fodsel', 'ferdig', { app })
        }
      } finally {
        await browser.close()
      }
    }
  })
}
