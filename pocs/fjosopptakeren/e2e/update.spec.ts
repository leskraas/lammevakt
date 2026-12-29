import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { devices, expect, test as plain, type Page } from '@playwright/test'
import { CODE, FARM_COOKIE, farmLogin, KEY, test, type Barn } from './barn'
import { inTime } from './push'

/** The last version on `main` where the farm's code opened the app. It can go with this file once `FARM_CODE` is taken out. */
const BEFORE = 'b2fc993c36f7f0d1da5254c1cf975e1280cb4c54'
const folder = join(tmpdir(), `lammevakt-before-${process.pid}`)

test.describe.configure({ mode: 'default' }) // one version from before, built once
plain.beforeAll(() => {
  plain.setTimeout(180_000)
  const parts = mkdtempSync(`${folder}-`)
  try {
    const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
    execFileSync('git', ['-C', root, 'archive', '-o', join(parts, 'app.tar'), `${BEFORE}:pocs/fjosopptakeren`])
    execFileSync('mkdir', ['-p', folder])
    execFileSync('tar', ['xf', join(parts, 'app.tar'), '-C', folder])
  } finally {
    rmSync(parts, { recursive: true })
  }
  symlinkSync(resolve('node_modules'), join(folder, 'node_modules'))
  execFileSync(resolve('node_modules/.bin/vite'), ['build', '--logLevel', 'error'], { cwd: folder })
})
plain.afterAll(() => rmSync(folder, { recursive: true, force: true }))

test.use({ channel: 'chromium', letIn: false, watches: true, userAgent: devices['Pixel 7'].userAgent })

const picture = (page: Page) => page.getByRole('img', { name: /bilde fra fjøset/i })

/** The newest picture gets through to the open page. */
async function expectNew(page: Page, barn: Barn, colour: string) {
  const [red, green, blue] = [...colour.slice(1)].map((digit) => parseInt(digit + digit, 16))
  await barn.upload(page, colour)
  await expect.poll(() => picture(page).evaluate((img: HTMLImageElement) => {
    const pen = new OffscreenCanvas(8, 8).getContext('2d')!
    pen.drawImage(img, 0, 0, 8, 8)
    return [...pen.getImageData(4, 2, 1, 1).data.slice(0, 3)]
  }).then((seen) => seen.every((value, i) => Math.abs(value - [red, green, blue][i]) < 12), () => false), { message: `sees ${colour}`, ...inTime }).toBe(true)
}

/** No address opens to one who is not in, and typing the code lets nobody new into this app. */
async function expectShut(barn: Barn, isNew: boolean) {
  for (const path of ['', 'natta', 'merkinger', 'folk', 'varsler', 'garden', `bilde/${'a'.repeat(32)}`]) {
    for (const cookie of ['', `${FARM_COOKIE}=${'a'.repeat(64)}`, 'lammevakt=made-up']) {
      const answer = await fetch(barn.url + path, { headers: { cookie, accept: 'text/html' }, redirect: 'manual' })
      if (isNew || path.startsWith('bilde')) expect(answer.status, path).toBe(401)
      else expect(await answer.text(), `the app from before asks for the code at /${path}`).toMatch(/Gårdskode/)
    }
  }
  for (const path of ['invitasjon', 'varsel']) expect((await fetch(barn.url + path, { method: 'POST' })).status, path).toBe(401)
  expect((await fetch(`${barn.receiver}/cameras/cam-1/newest`)).status).toBe(401)
  if (isNew) {
    const typed = await fetch(barn.url, { method: 'POST', body: new URLSearchParams({ code: CODE }), headers: { origin: new URL(barn.url).origin }, redirect: 'manual' })
    expect([typed.status, typed.headers.get('set-cookie')], 'the code').toEqual([401, null])
  }
}

/** The phone is asked only for a name, and the mark from before is there. */
async function giveName(page: Page, barn: Barn) {
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Du er alt inne.' })).toBeVisible(inTime)
  await page.getByLabel('Hva heter du?').fill('Mads')
  await page.getByRole('button', { name: 'Fortsett' }).tap()
  await expect(picture(page)).toBeVisible(inTime)
  await page.goto(`${barn.url}merkinger`)
  await expect(page.getByText(/^Lam født \d\d:\d\d/)).toHaveCount(1, inTime)
  await page.goto(barn.url)
  await expect(picture(page)).toBeVisible(inTime)
}

/** In the app from before: a phone that is in with the code, with a picture and a mark. */
async function begin(page: Page, barn: Barn) {
  await page.context().addCookies([{ name: FARM_COOKIE, value: farmLogin(), url: barn.url, httpOnly: true }])
  await page.goto(barn.url)
  await expectNew(page, barn, '#345')
  await page.getByRole('button', { name: 'Lam født nå' }).tap()
  await expect(page.getByRole('button', { name: 'Angre' })).toBeVisible(inTime)
  await expectShut(barn, false)
}

const alertRow = (page: Page) => page.getByRole('link', { name: /^Varsler/ })

test.describe('the app is updated first', () => {
  test.use({ before: { folder, app: true, receiver: true } })
  test('the phone keeps its pictures and marks through it all, and no address opens to a stranger', async ({ page, barn }) => {
    test.setTimeout(120_000)
    await begin(page, barn)

    await barn.updateApp()
    await expectNew(page, barn, '#a43') // the open page, from before
    await expectShut(barn, true)
    await giveName(page, barn)
    await expectNew(page, barn, '#3a4')
    expect(barn.log(), 'said once').toContain('The receiver is older than the app')
    await page.goto(`${barn.url}varsler`)
    await expect(page.getByText('Lammevakt varsler ikke ennå når bildene stopper.')).toBeVisible(inTime)

    await page.goto(barn.url)
    await expect(picture(page)).toBeVisible(inTime)
    await barn.updateReceiver()
    await expectNew(page, barn, '#43a')
    await expectShut(barn, true)
    await page.reload()
    await expect(picture(page), 'the new receiver has no list yet, and the database knows').toBeVisible(inTime)
    await page.goto(`${barn.url}varsler`)
    await expect(page.getByText('når det ikke har kommet bilder på 10 min')).toBeVisible(inTime)
  })
})

test.describe('the receiver is updated first', () => {
  test.use({ before: { folder, app: true, receiver: false } })
  test('the app from before goes on with it, and what its phones have is there in the new one', async ({ page, barn, request }) => {
    test.setTimeout(120_000)
    await begin(page, barn) // the new receiver under the app from before
    const told = await request.post(`${barn.url}varsel`, { headers: { authorization: `Bearer ${KEY}` }, data: {} })
    expect(told.status(), 'it takes no alerts, so the receiver asks again').toBeGreaterThanOrEqual(400)
    barn.age(11 * 60)
    await expect(page.getByText(/uten bilder/).first(), 'and the page itself says that the pictures have stopped').toBeVisible(inTime)
    await expectNew(page, barn, '#5a3')

    await barn.updateApp()
    await expectNew(page, barn, '#a43')
    await expectShut(barn, true)
    await giveName(page, barn)
    await expectNew(page, barn, '#3a4')
    await page.goto(`${barn.url}garden`)
    await expect(alertRow(page)).toBeVisible()
  })
})
