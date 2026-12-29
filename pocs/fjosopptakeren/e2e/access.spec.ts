import { execFileSync } from 'node:child_process'
import { scryptSync } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { encode } from 'uqr'
import { CODE, expectGoodPage, FARM_COOKIE, farmLogin, KEY, makeKey, takeUp, test, type Barn } from './barn'

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }
test.use({ letIn: false, userAgent: PHONE.userAgent })

const SHOTS = process.env.SHOTS
/** Checks the page at four widths, and keeps a picture of it when a folder is given. */
async function look(page: Page, name: string) {
  await expectGoodPage(page)
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}
const phone = async (browser: Browser, options: Parameters<Browser['newContext']>[0] = PHONE) => (await browser.newContext(options)).newPage()
/** What a data call answers a device: the address is one that a device that is in has used. */
const status = async (context: BrowserContext, address: string) => {
  const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join('; ') // Playwright's own requests leave out a cookie that is only for HTTPS
  return (await fetch(address, { headers: { cookie, 'sec-fetch-site': 'same-origin' }, redirect: 'manual' })).status
}
/** An address as somebody may write it. The router takes most of them for the same one, and an extra slash in front is sent on to the one without. */
const spellings = (path: string) => [
  path, path.toUpperCase(), path[0].toUpperCase() + path.slice(1), `${path}/`, `/${path}`, `/${path}//`,
  `%${path.charCodeAt(0).toString(16)}${path.slice(1)}`, `%${path.toUpperCase().charCodeAt(0).toString(16)}${path.slice(1)}/`,
]
const cookieOf = async (context: BrowserContext) => (await context.cookies()).find(({ name }) => name === 'lammevakt')
/** The QR code on the page is drawn square for square as the one for this link. */
async function expectCode(page: Page, link: string) {
  const { data, size } = encode(link, { ecc: 'M', border: 0 })
  const drawn = await page.locator('.ac-qr svg').evaluate((svg: SVGSVGElement, size) => {
    const path = svg.querySelector('path')!
    return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => path.isPointInFill(new DOMPoint(x + 0.5, y + 0.5))))
  }, size)
  expect(drawn).toEqual(data)
}
/** Opens «Inviter noen», and gives the link its code holds. */
async function inviteFrom(page: Page, barn: Barn) {
  const made = page.waitForResponse((answer) => answer.request().method() === 'POST' && answer.url().includes('/_serverFn/'))
  await page.goto(`${barn.url}folk/inviter`)
  const [link] = /http[^"]+\/inn#[\w-]{43}/.exec(await (await made).text())!
  await expectCode(page, link)
  return link
}
const waiting = (page: Page) => page.getByRole('heading', { name: 'Kameraet er ikke koblet til.' })

/** Opens «Fjøset» with a picture, and gives the addresses it asked for data and the picture at. */
async function seeBarn(page: Page, barn: Barn) {
  const asked = ['/_serverFn/', '/bilde/'].map((part) => page.waitForResponse((answer) => answer.url().includes(part)))
  await page.goto(barn.url)
  await barn.upload(page, '#345')
  await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible({ timeout: 10_000 })
  return (await Promise.all(asked)).map((answer) => answer.url())
}

test('an invitation lets one person in with a tap and a name, is used by nothing else, and «Fjern» shuts them out', async ({ page, barn, browser }) => {
  test.setTimeout(120_000)
  // The owner's command gives the farm's first link.
  const settings = join(mkdtempSync(join(tmpdir(), 'invite-')), 'settings.toml')
  writeFileSync(settings, `key = "${KEY}"\n[cameras]\ncam-1 = "made-up"\n`)
  const said = execFileSync('uv', ['run', '--frozen', 'python', '-m', 'receiver.invite', settings, barn.url], { cwd: 'receiver', encoding: 'utf8' })
  const first = said.trim().split('\n').at(-1)!
  expect(first).toMatch(/\/inn#[\w-]{43}$/)

  await page.goto(first)
  await expect(page.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
  await look(page, 'forste-lenke')
  await page.getByLabel('Hva heter du?').fill('  Ola ')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expect(waiting(page)).toBeVisible()
  const data = await seeBarn(page, barn)
  expect(await cookieOf(page.context())).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' })

  await page.goto(`${barn.url}folk`)
  await expect(page.getByText('Den siste som er med, kan ikke fjernes.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fjern' })).toHaveCount(0)
  await look(page, 'folk-alene')
  await page.getByRole('link', { name: 'Inviter noen' }).tap()
  await expect(page.getByRole('img', { name: 'QR-kode med invitasjonen' })).toBeVisible()
  await look(page, 'inviter')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  await page.getByRole('button', { name: 'Send lenke i stedet' }).tap()
  await expect(page.getByText('Lenka er kopiert.')).toBeVisible()
  const link = (await page.evaluate(() => navigator.clipboard.readText())).split(' ').at(-1)!
  await expectCode(page, link)

  // A message app's preview, also one that runs the page.
  const preview = await phone(browser)
  await preview.goto(link)
  await expect(preview.getByRole('heading', { name: 'Ola vil ha deg med i fjøset.' })).toBeVisible()
  await expect(preview.getByRole('button', { name: 'Se en natt' })).toHaveCount(0)

  const kari = await phone(browser)
  await kari.goto(link)
  await look(kari, 'invitert')
  await kari.getByLabel('Hva heter du?').fill('Kari')
  // The answer to the first tap is lost on the way.
  let lost = 0
  await kari.route('**/inn/bli-med', async (route) => {
    if (lost++) return route.continue()
    // Asked by this test itself, so that the cookie in the answer is lost too.
    const answer = await fetch(route.request().url(), { method: 'POST', headers: { origin: new URL(barn.url).origin, 'content-type': 'application/json' }, body: route.request().postData()! })
    expect(await answer.json()).toEqual({ state: 'in' })
    await route.abort()
  })
  await kari.getByRole('button', { name: 'Bli med' }).tap()
  await expect(kari.getByText('Får ikke kontakt med Lammevakt. Prøv igjen.')).toBeVisible()
  await kari.getByRole('button', { name: 'Bli med' }).tap()
  await expect(kari.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible()

  await preview.reload()
  await expect(preview.getByRole('heading', { name: 'Lenka virker ikke lenger.' })).toBeVisible()
  await look(preview, 'lenke-brukt')
  await expect(preview.getByRole('heading', { name: 'Lenka virker ikke lenger.' }), 'as large as on the other pages').toHaveCSS('font-size', '30px')
  const late = await preview.request.post(`${barn.url}inn/bli-med`, { headers: { origin: new URL(barn.url).origin }, data: { name: 'Per', invitation: link.split('#')[1], key: makeKey() } })
  expect(await late.json()).toEqual({ state: 'used' })

  // An invitation Kari makes, for later.
  const hers = await inviteFrom(kari, barn)
  const whatIsSeen = async (link: string) => (await (await preview.request.post(`${barn.url}inn/hvem`, { headers: { origin: new URL(barn.url).origin }, data: { invitation: link.split('#')[1], key: makeKey() } })).json()).state
  expect(await whatIsSeen(hers)).toBe('invited')
  await kari.goto(barn.url)

  await page.goto(`${barn.url}folk`)
  await expect(page.locator('.lv-row b')).toHaveText(['Ola', 'Kari'])
  await expect(page.getByText('Denne telefonen')).toBeVisible()
  await look(page, 'folk')
  expect(await Promise.all(data.map((address) => status(kari.context(), address)))).toEqual([200, 200])
  await page.getByRole('button', { name: 'Fjern: Kari' }).tap()
  await expect(page.getByRole('button', { name: 'Angre: Kari' })).toBeVisible()
  await look(page, 'folk-fjernet')
  expect(await whatIsSeen(hers), 'an invitation from who is removed').toBe('used')
  expect(await Promise.all(data.map((address) => status(kari.context(), address)))).toEqual([401, 401])
  await expect(kari.getByRole('heading', { name: 'Du er ikke med lenger.' })).toBeVisible({ timeout: 10_000 }) // the open page gave way by itself
  await look(kari, 'ute')
  await kari.goto(link)
  await expect(kari.getByRole('heading', { name: 'Lenka virker ikke lenger.' })).toBeVisible()

  await page.getByRole('button', { name: 'Angre: Kari' }).tap()
  await expect(page.getByRole('button', { name: 'Fjern: Kari' })).toBeVisible()
  await kari.goto(barn.url)
  await expect(kari.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible()

  // Without the receiver nobody is gone yet, and the page says so.
  barn.silence()
  await page.getByRole('button', { name: 'Fjern: Kari' }).tap()
  await expect(page.getByText('Kari er ikke fjernet ennå.')).toBeVisible({ timeout: 15_000 })
  await look(page, 'folk-ikke-fjernet')
  barn.wake()
  await page.getByRole('button', { name: 'Prøv igjen: Kari' }).tap()
  await expect(page.getByRole('button', { name: 'Angre: Kari' })).toBeVisible()
  expect(await status(kari.context(), data[0])).toBe(401)

  const secrets = [KEY, CODE, link.split('#')[1], first.split('#')[1], (await cookieOf(page.context()))!.value]
  for (const secret of secrets) expect(barn.log().includes(secret), 'a secret is in the log').toBe(false)
})

test('a stranger gets nothing at any address but the invitation page', async ({ page, barn, browser, playwright }) => {
  const ola = await phone(browser)
  await barn.join(ola.context().request, 'Ola')
  const data = await seeBarn(ola, barn)
  const token = makeKey()
  for (const cookie of ['', 'lammevakt=made-up', `lammevakt=${token}`, `${FARM_COOKIE}=${'a'.repeat(64)}`]) {
    const stranger = await playwright.request.newContext({ extraHTTPHeaders: { cookie } })
    for (const address of [...data, `${barn.url}bilde/${'a'.repeat(32)}`]) {
      for (const accept of ['*/*', 'text/html']) {
        const got = await stranger.get(address, { headers: { accept } })
        expect([got.status(), await got.text()], `${cookie} ${address}`).toEqual([401, ''])
      }
    }
    for (const path of ['', 'natta', 'tall', 'merkinger', 'garden', 'varsler', 'varsel', 'kamera', 'kameraet', 'kamera/pc', 'se-en-natt', 'folk', 'folk/inviter', 'folk/pc', 'slipp-inn', 'invitasjon', 'inn/', 'inn/hvem', 'inn/annet', 'INN', 'bilde/x', '_serverFn/x', 'access', 'finnes-ikke']) {
      const got = await stranger.get(barn.url + path, { headers: { accept: 'text/html' }, maxRedirects: 0 })
      expect(got.status(), path).toBe(401)
      const said = await got.text()
      expect(said.length, path).toBeLessThan(600)
      expect(said, path).not.toMatch(/_serverFn|<script/)
    }
    for (const method of ['HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) for (const at of [barn.url, `${barn.url}inn`]) expect((await stranger.fetch(at, { method })).status(), method).toBe(401)
    expect((await stranger.post(`${barn.url}invitasjon`)).status()).toBe(401)
    expect((await stranger.post(barn.url, { form: { code: CODE } })).status(), 'the code lets nobody in').toBe(401)
    expect((await stranger.get(`${barn.url}inn`)).status()).toBe(200)
    const elsewhere = await stranger.post(`${barn.url}inn/hvem`, { headers: { origin: 'https://example.com' }, data: {} })
    expect(elsewhere.status(), 'another site').toBe(403)
    const origin = new URL(barn.url).origin
    for (const [what, data, answer] of [['bli-med', { name: ' \u200b ', key: makeKey() }, 400], ['bank', { kind: 'x' }, 400], ['constructor', {}, 401], ['hvem', { invitation: 'x'.repeat(5_000) }, 400]] as const) {
      expect((await stranger.post(`${barn.url}inn/${what}`, { headers: { origin }, data })).status(), what).toBe(answer)
    }
    for (const file of ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'sw.js']) expect((await stranger.get(barn.url + file)).status(), file).toBe(200)
    await stranger.dispose()
  }
  const withKey = { headers: { authorization: `Bearer ${KEY}` } }
  expect((await page.request.get(data[0], withKey)).status(), 'the receiver’s key opens only its own').toBe(401)
  expect((await ola.request.post(`${barn.url}invitasjon`)).status(), 'nor does a phone open that').toBe(401)

  await page.goto(`${barn.url}natta`)
  await expect(page).toHaveURL(`${barn.url}inn`)
  await expect(page.getByText('Er du ny? Be om en lenke fra en på gården.')).toBeVisible()
  await look(page, 'fremmed')
  await page.getByRole('button', { name: 'Se en natt' }).tap()
  await expect(page.getByRole('heading', { name: 'Hun er urolig.' })).toBeVisible()
  await expect(page.getByText('Tegnet eksempel')).toBeVisible()
  await page.getByRole('button', { name: 'Avslutt' }).tap()
  await expect(page.getByRole('button', { name: 'Er du alt med?' })).toBeVisible()
})

test('however an address is spelled, what is the receiver’s is the receiver’s alone, and what is shut is shut', async ({ page, barn, playwright }) => {
  await barn.join(page.context().request, 'Ola')
  await page.goto(barn.url)
  const mine = `lammevakt=${(await cookieOf(page.context()))!.value}`
  const origin = new URL(barn.url).origin
  const ask = async (path: string, cookie: string, data: object, headers = {}) => {
    const answer = await fetch(barn.url + path, { method: 'POST', headers: { cookie, origin, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) })
    return [answer.status, await answer.text()]
  }
  const gap = { camera: 'cam-1', from: '2027-04-07T00:34:12.000Z', to: null, minutes: 10 }
  for (const [address, data] of [['invitasjon', {}], ['varsel', gap]] as const) {
    for (const path of spellings(address)) {
      for (const cookie of [mine, `${FARM_COOKIE}=${farmLogin()}`, `${FARM_COOKIE}=${farmLogin()}; uten-navn=1`, '']) {
        expect((await ask(path, cookie, data))[0], `${path} for ${cookie.split('=')[0] || 'a stranger'}`).toBe(401)
      }
    }
  }
  expect((await ask('%2569nvitasjon', mine, {}))[0], 'written twice over it is no address').toBe(404)
  expect((await ask('invitasjon', '', {}, { authorization: `Bearer ${KEY}` }))[0], 'the receiver itself').toBe(200)

  const stranger = await playwright.request.newContext()
  for (const address of ['natta', 'folk', 'folk/inviter', 'slipp-inn', 'kamera/pc', 'inn/hvem']) {
    for (const path of spellings(address)) {
      const got = await stranger.get(barn.url + path, { headers: { accept: 'text/html' } })
      expect([got.status(), /_serverFn|<script/.test(await got.text())], path).toEqual([401, false])
    }
  }
  for (const what of ['hvem', 'bli-med', 'bank', 'svar']) {
    for (const path of [`Inn/${what}`, `INN/${what.toUpperCase()}`, `inn/${what}/`]) expect((await ask(path, '', {}))[0], `${path}: only the exact address is open`).toBe(401)
  }
  await stranger.dispose()
})

test('a PC gets in with a yes from a phone that is in, and goes when the person does', async ({ page, barn, browser }) => {
  await barn.join(page.context().request, 'Ola')
  await page.goto(`${barn.url}folk/pc`)
  await look(page, 'pc-ny')
  const pc = await phone(browser, { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } })
  const open = async () => {
    const made = pc.waitForResponse('**/inn/bank')
    await pc.getByRole('button', { name: /Er du alt med\?|Prøv igjen/ }).click()
    return `${barn.url}slipp-inn#${(await (await made).json()).id}`
  }
  await pc.goto(barn.url)
  let code = await open()
  await expect(pc.getByRole('img', { name: 'QR-kode for denne PC-en' })).toBeVisible()
  await look(pc, 'pc-ny-kode')
  await page.goto(code)
  await expect(page.getByRole('heading', { name: 'Slippe inn denne PC-en?' })).toBeVisible()
  const number = await page.locator('.ac-number').innerText()
  await expect(pc.locator('.ac-number')).toHaveText(number)
  await look(page, 'pc-ny-si-ja')
  await look(pc, 'pc-ny-tall')
  await page.getByRole('button', { name: 'Nei' }).tap()
  await expect(pc.getByRole('heading', { name: 'Telefonen sa nei.' })).toBeVisible()
  await pc.goto(barn.url)
  code = await open()
  await page.goto('about:blank')
  await page.goto(code)
  await page.getByRole('button', { name: 'Slipp inn' }).tap()
  await expect(page.getByRole('heading', { name: 'PC-en er inne.' })).toBeVisible()
  await expect(waiting(pc)).toBeVisible()
  await pc.goto(`${barn.url}folk`)
  await expect(pc.locator('.lv-row b')).toHaveText(['Ola'])
  await expect(pc.getByText('Denne PC-en')).toBeVisible()

  // One that types the address of the steps, as «Bruk en PC» says, comes to them.
  const other = await phone(browser, { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } })
  await other.goto(`${barn.url}kamera/pc`)
  const made = other.waitForResponse('**/inn/bank')
  await other.getByRole('button', { name: 'Er du alt med?' }).click()
  await page.goto('about:blank')
  await page.goto(`${barn.url}slipp-inn#${(await (await made).json()).id}`)
  await page.getByRole('button', { name: 'Slipp inn' }).tap()
  await expect(other).toHaveURL(`${barn.url}kamera/pc`)
  await other.context().close()

  const kari = await phone(browser)
  await barn.join(kari.context().request, 'Kari')
  await kari.goto(`${barn.url}folk`)
  await kari.getByRole('button', { name: 'Fjern: Ola' }).tap()
  await expect(kari.getByRole('button', { name: 'Angre: Ola' })).toBeVisible()
  for (const device of [page, pc]) {
    await device.goto(barn.url)
    await expect(device.getByRole('heading', { name: 'Du er ikke med lenger.' })).toBeVisible()
  }
})

test('a yes or a no whose answer is lost is sent again, and a phone that didn’t give it can’t claim it', async ({ page, barn, browser }) => {
  await barn.join(page.context().request, 'Ola')
  const kari = await phone(browser)
  await barn.join(kari.context().request, 'Kari')
  for (const [button, said] of [['Slipp inn', 'PC-en er inne.'], ['Nei', 'Ikke sluppet inn.']]) {
    const pc = await browser.newContext()
    const { id } = await (await pc.request.post(`${barn.url}inn/bank`, { headers: { origin: new URL(barn.url).origin }, data: { kind: 'pc' } })).json()
    for (const one of [page, kari]) {
      await one.goto('about:blank')
      await one.goto(`${barn.url}slipp-inn#${id}`)
      await expect(one.getByRole('heading', { name: 'Slippe inn denne PC-en?' })).toBeVisible()
    }
    let lost = 0
    await page.route('**/_serverFn/**', async (route) => { if (lost++) return route.continue(); await route.fetch(); await route.abort() })
    await page.getByRole('button', { name: button }).tap()
    await expect(page.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible()
    await page.getByRole('button', { name: 'Prøv igjen' }).tap()
    await expect(page.getByRole('heading', { name: said })).toBeVisible()
    await page.unroute('**/_serverFn/**')
    await kari.getByRole('button', { name: 'Slipp inn' }).tap()
    await expect(kari.getByRole('heading', { name: 'Koden virker ikke lenger.' })).toBeVisible()
    await pc.close()
  }
})

test('the Home Screen app gets in with a yes in the same phone’s Safari, and not from another network', async ({ page, barn, browser }) => {
  const as = (standalone: boolean) => `Object.defineProperty(navigator, 'standalone', { value: ${standalone} })`
  const home = await phone(browser, { ...PHONE, extraHTTPHeaders: { 'x-forwarded-for': '2001:db8:1:2:aaaa::1' } })
  await home.addInitScript(as(true))
  await home.goto(barn.url)
  await expect(home.getByRole('heading', { name: 'Åpne Lammevakt i Safari og si ja der.' })).toBeVisible()
  await expect(home.getByRole('button')).toHaveCount(0)
  await look(home, 'hjem')
  const number = await home.locator('.ac-number').innerText()

  const elsewhere = await phone(browser, { ...PHONE, extraHTTPHeaders: { 'x-forwarded-for': '2001:db8:1:3::1' } })
  await elsewhere.addInitScript(as(false))
  await barn.join(elsewhere.context().request, 'Kari')
  const asked = elsewhere.waitForResponse((answer) => answer.request().method() === 'POST' && answer.url().includes('/_serverFn/'))
  const posts: string[] = []
  elsewhere.on('request', (request) => request.method() === 'POST' && posts.push(request.url()))
  await elsewhere.goto(barn.url)
  await asked
  await expect(waiting(elsewhere)).toBeVisible()
  expect(elsewhere.url()).toBe(barn.url)
  await elsewhere.waitForTimeout(6_000)
  expect(posts, 'once when it is opened').toHaveLength(1)
  await takeUp(elsewhere)
  await expect.poll(() => posts.length, 'and once when it is taken up').toBe(2)

  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '2001:db8:1:2:bbbb::2' })
  await page.addInitScript(as(false))
  await barn.join(page.context().request, 'Ola')
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: `Står det ${number} på Hjem-skjermen?` })).toBeVisible()
  await look(page, 'hjem-si-ja')
  await page.getByRole('button', { name: 'Ja, slipp inn' }).tap()
  await expect(waiting(home)).toBeVisible()
})

test('a phone with the farm’s code stays in and gives only a name', async ({ page, context, barn, browser }) => {
  const old = [{ name: FARM_COOKIE, value: farmLogin(), url: barn.url, httpOnly: true }]
  await context.addCookies(old)
  const ola = await phone(browser)
  await barn.join(ola.context().request, 'Kari')
  const data = await seeBarn(ola, barn)
  expect(await Promise.all(data.map((address) => status(context, address))), 'an open page goes on').toEqual([200, 200])
  const asked = await page.request.post(`${barn.url}inn/svar`, { headers: { origin: new URL(barn.url).origin }, data: {} })
  expect(await asked.json(), 'nor does it let anybody in').not.toEqual({ state: 'in' })

  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('heading', { name: 'Du er alt inne.' })).toBeVisible()
  await look(page, 'bare-navn')
  await page.getByLabel('Hva heter du?').fill('Ola')
  await page.getByRole('button', { name: 'Fortsett' }).tap()
  await expect(page.getByRole('img', { name: 'Siste bilde fra fjøset' })).toBeVisible()
  expect((await context.cookies()).map(({ name }) => name)).toEqual(['lammevakt'])

  await page.goto(`${barn.url}folk`)
  await page.getByRole('button', { name: 'Fjern: Kari' }).tap()
  await expect(page.getByRole('button', { name: 'Angre: Kari' })).toBeVisible()
  expect(await status(ola.context(), data[0])).toBe(401)
  await ola.context().addCookies(old)
  expect(await status(ola.context(), data[0]), 'who is removed can’t fall back on the code').toBe(401)
})

test('without a name a phone with the farm’s code sees the barn for an hour, and decides nothing about who is in', async ({ page, context, barn, browser }) => {
  const kari = await phone(browser)
  await barn.join(kari.context().request, 'Kari')
  // What a phone that is in asks when it invites, removes and lets in.
  const asked: { url: string; method: string; headers: Record<string, string>; body?: string }[] = []
  kari.on('request', (one) => {
    if (one.url().includes('/_serverFn/')) asked.push({ url: one.url(), method: one.method(), headers: Object.fromEntries(Object.entries(one.headers()).filter(([name]) => !/^:|^(cookie|host|connection|content-length)$/.test(name))), body: one.postData() ?? undefined })
  })
  await barn.join(context.request, 'Per')
  await kari.goto(`${barn.url}folk/inviter`)
  await expect(kari.getByRole('img', { name: 'QR-kode med invitasjonen' })).toBeVisible()
  const pc = await browser.newContext()
  const { id } = await (await pc.request.post(`${barn.url}inn/bank`, { headers: { origin: new URL(barn.url).origin }, data: { kind: 'pc' } })).json()
  await kari.goto(`${barn.url}slipp-inn#${id}`)
  await kari.route('**/_serverFn/**', (route) => (route.request().postData()?.includes('yes') ? route.abort() : route.continue()))
  await kari.getByRole('button', { name: 'Slipp inn' }).tap()
  await expect(kari.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible()
  await kari.unroute('**/_serverFn/**')
  await kari.goto(`${barn.url}folk`)
  await kari.route('**/_serverFn/**', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await kari.getByRole('button', { name: 'Fjern: Per' }).tap()
  await expect(kari.getByText('Per er ikke fjernet ennå.')).toBeVisible()
  const theirs = asked.filter(({ url, method }, i) => asked.findIndex((one) => one.url === url && one.method === method) === i)
  expect(theirs.map(({ method }) => method).sort(), 'invite, ask who waits, let in, the list, remove').toEqual(['GET', 'POST', 'POST', 'POST', 'POST'])

  await context.clearCookies()
  await context.addCookies([{ name: FARM_COOKIE, value: farmLogin(), url: barn.url }])
  for (const { body, ...one } of theirs) {
    const answer = await fetch(one.url, { ...one, headers: { ...one.headers, cookie: `${FARM_COOKIE}=${farmLogin()}; uten-navn=ja` }, body })
    expect(await answer.text(), `${one.method} ${body ?? ''}`).toContain('Only for somebody who is in with a name')
  }
  await kari.unroute('**/_serverFn/**')
  await kari.reload()
  await expect(kari.locator('.lv-row b'), 'nobody is added or removed').toHaveText(['Kari', 'Per'])
  await expect(kari.getByRole('button', { name: /^Fjern/ })).toHaveCount(1)
  expect(await (await pc.request.post(`${barn.url}inn/svar`, { headers: { origin: new URL(barn.url).origin, cookie: (await pc.cookies()).map(({ name, value }) => `${name}=${value}`).join() }, data: {} })).json()).not.toEqual({ state: 'in' })
  await pc.close()

  // It is offered when the name can't be stored.
  await page.route('**/inn/bli-med', (route) => route.abort())
  await page.goto(barn.url)
  await page.getByLabel('Hva heter du?').fill('Ola')
  await page.getByRole('button', { name: 'Fortsett' }).tap()
  await page.getByRole('button', { name: 'Se fjøset uten navn' }).tap()
  await expect(waiting(page)).toBeVisible()
  const until = (await context.cookies()).find(({ name }) => name === 'uten-navn')!.expires * 1000 - Date.now()
  expect(until).toBeGreaterThan(3_500_000)
  expect(until).toBeLessThanOrEqual(3_600_000)
  await page.goto(`${barn.url}natta`)
  await expect(page).toHaveURL(`${barn.url}natta`)
  for (const path of ['folk', 'folk/inviter', 'folk/pc', `slipp-inn#${id}`]) { // these need a name, and say so
    await page.goto(barn.url + path)
    await expect(page.getByRole('heading', { name: 'Du er alt inne.' }), path).toBeVisible()
  }
  await context.clearCookies({ name: 'uten-navn' })
  await page.goto(`${barn.url}natta`)
  await expect(page.getByRole('heading', { name: 'Du er alt inne.' }), 'when the hour is over').toBeVisible()
})

test('the way over is shut when the farm has no code any more, and that is no fault', async ({ page, context, barn }) => {
  await context.addCookies([{ name: FARM_COOKIE, value: farmLogin(), url: barn.url }])
  await barn.changeCode('')
  await page.goto(barn.url)
  await expect(page.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
  expect(barn.log()).not.toContain('FARM_CODE')
})

for (const farmCode of ['for-kort', 'for-lang'.repeat(26)]) {
  test.describe(`with a FARM_CODE of ${farmCode.length} characters`, () => {
    test.use({ farmCode })
    test('the way over is shut, and only the log says why, without the code', async ({ page, context, barn }) => {
      await context.addCookies([{ name: FARM_COOKIE, value: farmLogin(farmCode), url: barn.url }])
      await page.goto(barn.url)
      await expect(page.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
      expect(barn.log()).toContain('FARM_CODE must have 10 to 200 characters')
      expect(barn.log()).not.toContain(farmCode)
    })
  })
}

test.describe('without the receiver’s key', () => {
  test.use({ appKey: '' })
  test('a login made without it opens nothing, and the log says why', async ({ barn, request }) => {
    for (const salt of [FARM_COOKIE, `${FARM_COOKIE} `, `${FARM_COOKIE} null`]) {
      const cookie = `${FARM_COOKIE}=${scryptSync(CODE, salt, 32).toString('hex')}`
      const got = await request.get(barn.url, { headers: { cookie, accept: 'text/html' } })
      expect([401, 503], cookie).toContain(got.status())
      expect(await got.text()).not.toMatch(/_serverFn|<script/)
    }
    expect(barn.log()).toContain('RECEIVER_KEY must be set')
  })
})

test('two who remove each other at once can’t leave the farm without anybody', async ({ page, barn, browser }) => {
  const kari = await phone(browser)
  await barn.join(page.context().request, 'Ola')
  await barn.join(kari.context().request, 'Kari')
  await Promise.all([page, kari].map((one) => one.goto(`${barn.url}folk`)))
  const buttons = [page.getByRole('button', { name: 'Fjern: Kari' }), kari.getByRole('button', { name: 'Fjern: Ola' })]
  await Promise.all(buttons.map((button) => expect(button).toBeVisible()))
  await Promise.all(buttons.map((button) => button.tap()))
  await expect(page.getByText(/^Er ikke med lenger|^Du er ikke med lenger\.$/)).toBeVisible({ timeout: 15_000 })
  const left = await Promise.all([page, kari].map((one) => status(one.context(), `${barn.url}folk`)))
  expect(left.sort()).toEqual([200, 401])
})

test('two taps at once with one invitation give one person', async ({ page, barn, playwright }) => {
  await barn.join(page.context().request, 'Ola')
  const invitation = (await barn.invite()).split('#')[1]
  const tap = async (name: string) => {
    const device = await playwright.request.newContext()
    const answer = await device.post(`${barn.url}inn/bli-med`, { headers: { origin: new URL(barn.url).origin }, data: { name, invitation, key: makeKey() } })
    const { state } = await answer.json()
    await device.dispose()
    return state
  }
  expect((await Promise.all([tap('Kari'), tap('Per')])).sort()).toEqual(['in', 'used'])
  await page.goto(`${barn.url}folk`)
  await expect(page.locator('.lv-row b')).toHaveCount(2)
})

test.describe('with a database that can be looked into', () => {
  test.use({ before: { keepsDatabase: true } })
  test('an invitation is good for 24 hours, a device waits for 10 minutes, and no token can be read from the database or the log', async ({ barn, browser }) => {
    const origin = new URL(barn.url).origin
    const [ola, late, pc] = (await Promise.all([0, 1, 2].map(() => browser.newContext()))).map((one) => one.request)
    const ask = async (who: typeof ola, what: string, data = {}) => {
      // Said here, since these questions go by plain HTTP and leave a secure cookie out.
      const cookie = (await who.storageState()).cookies.map(({ name, value }) => `${name}=${value}`).join('; ')
      return (await who.post(`${barn.url}inn/${what}`, { headers: { origin, cookie }, data })).json()
    }
    const sql = (query: string) => barn.updateApp(async (folder) => {
      const database = new PGlite(folder)
      await database.exec(query)
      await database.close()
    })
    const first = (await barn.invite()).split('#')[1], used = { name: 'Ola', invitation: first, key: makeKey() }
    expect(await ask(ola, 'bli-med', used)).toEqual({ state: 'in' })
    const invitation = (await barn.invite()).split('#')[1]
    expect(await ask(pc, 'bank', { kind: 'pc' })).toMatchObject({ state: 'waits' })

    const seen: string[] = []
    await barn.updateApp(async (folder) => {
      const database = new PGlite(folder)
      const { rows } = await database.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'public'")
      for (const { name } of rows) seen.push(name, JSON.stringify((await database.query(`select * from "${name}"`)).rows))
      await database.exec("update invitation set made_at = now() - interval '23 hours 58 minutes'; update knock set made_at = now() - interval '9 minutes'")
      await database.close()
    })
    expect(seen).toEqual(expect.arrayContaining(['person', 'access', 'invitation', 'knock']))
    const cookies = (await Promise.all([ola, pc].map((one) => one.storageState()))).flatMap((state) => state.cookies.map(({ value }) => value))
    expect(cookies).toHaveLength(2)
    for (const token of [first, invitation, used.key, ...cookies]) expect([seen.join().includes(token), barn.log().includes(token)]).toEqual([false, false])

    expect(await ask(late, 'hvem', { invitation, key: makeKey() })).toEqual({ state: 'first' })
    expect(await ask(pc, 'svar')).toEqual({ state: 'waits' })
    await sql("update invitation set made_at = now() - interval '24 hours'; update knock set made_at = now() - interval '10 minutes'; update access set made_at = now() - interval '10 minutes'")
    expect(await ask(late, 'hvem', { invitation, key: makeKey() })).toEqual({ state: 'used' })
    expect(await ask(late, 'bli-med', { name: 'Kari', invitation, key: makeKey() })).toEqual({ state: 'used' })
    expect(await ask(pc, 'svar')).toEqual({ state: 'gone' })
    expect(await ask(late, 'bli-med', used), 'the first tap sent again').toEqual({ state: 'used' })
  })
})

test.describe('with a database that can be changed', () => {
  test.use({ before: { keepsDatabase: true } })
  test('a name whose answer was lost can be given again an hour later, by the same phone, and is one person', async ({ barn }) => {
    const origin = new URL(barn.url).origin, key = makeKey()
    const give = async () => (await fetch(`${barn.url}inn/bli-med`, { method: 'POST', headers: { origin, 'content-type': 'application/json', cookie: `${FARM_COOKIE}=${farmLogin()}` }, body: JSON.stringify({ name: 'Ola', key }) })).json()
    expect(await give()).toEqual({ state: 'in' })
    let people = 0
    await barn.updateApp(async (folder) => {
      const database = new PGlite(folder)
      await database.exec("update access set made_at = now() - interval '61 minutes'")
      await database.close()
    })
    expect(await give()).toEqual({ state: 'in' })
    await barn.updateApp(async (folder) => {
      const database = new PGlite(folder)
      people = (await database.query('select 1 from person')).rows.length
      await database.close()
    })
    expect(people).toBe(1)
  })
})

test('at most 20 devices wait at a time', async ({ barn, playwright }) => {
  const states: string[] = []
  for (let i = 0; i < 21; i++) {
    const one = await playwright.request.newContext()
    states.push((await (await one.post(`${barn.url}inn/bank`, { headers: { origin: new URL(barn.url).origin }, data: { kind: 'pc' } })).json()).state)
    await one.dispose()
  }
  expect([states.filter((state) => state === 'waits').length, states[20]]).toEqual([20, 'full'])
})

test('a browser that stores nothing for the page gets in too', async ({ page, barn }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('refused') } }))
  await page.goto(await barn.invite())
  await page.getByLabel('Hva heter du?').fill('Ola')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expect(waiting(page)).toBeVisible()
})

test('the invitation page and the pages behind it have the name, the icon and the way to open for the home screen', async ({ page, barn }) => {
  const expectApp = async () => {
    await expect(page).toHaveTitle('Lammevakt')
    for (const [name, content] of [['apple-mobile-web-app-title', 'Lammevakt'], ['apple-mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-status-bar-style', 'black-translucent']]) {
      await expect(page.locator(`meta[name=${name}]`)).toHaveAttribute('content', content)
    }
    const { icon, manifest, sizes } = await page.evaluate(async () => {
      const href = (rel: string) => document.querySelector<HTMLLinkElement>(`link[rel=${rel}]`)!.href
      const manifest = await (await fetch(href('manifest'))).json()
      const sizes = await Promise.all([href('apple-touch-icon'), ...manifest.icons.map((icon: { src: string }) => icon.src)].map(async (src) => {
        const image = Object.assign(new Image(), { src })
        await image.decode()
        return `${image.naturalWidth}x${image.naturalHeight}`
      }))
      return { icon: href('icon'), manifest, sizes }
    })
    expect(icon).toBe(`${barn.url}icon.svg`)
    expect(manifest).toMatchObject({ name: 'Lammevakt', short_name: 'Lammevakt', start_url: '/', display: 'standalone', background_color: '#0b0e10', theme_color: '#0b0e10' })
    expect(sizes).toEqual(['180x180', '192x192', '512x512'])
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(sizes.slice(1))
  }
  await page.goto(await barn.invite())
  await expect(page.getByLabel('Hva heter du?')).toBeVisible()
  await expectApp()
  await page.getByLabel('Hva heter du?').fill('Ola')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expect(waiting(page)).toBeVisible()
  await expectApp()
})

test('while the way in is slow to come, a refused page shows nothing, and asks once more when that came to nothing', async ({ page, barn, browser }) => {
  test.setTimeout(90_000)
  const ola = await phone(browser)
  await barn.join(ola.context().request, 'Ola')
  await barn.join(page.context().request, 'Kari')
  await seeBarn(page, barn)
  const loads: (() => Promise<void>)[] = []
  await page.route(barn.url, (route) => { loads.push(() => (loads.length > 1 ? route.continue() : route.abort('aborted'))) }) // held, as on a weak line
  // The page tells by itself how much of it can be seen, since the browser answers no questions about it while a load is held.
  let seen = -1
  page.on('console', (said) => { if (said.text().startsWith('seen ')) seen = Number(said.text().slice(5)) })
  await page.evaluate(() => { setInterval(() => console.log(`seen ${[...document.querySelectorAll('main *')].filter((part) => part.checkVisibility()).length}`), 100) })
  await expect.poll(() => seen).toBeGreaterThan(0)

  await ola.goto(`${barn.url}folk`)
  await ola.getByRole('button', { name: 'Fjern: Kari' }).tap()
  await expect.poll(() => seen, { timeout: 10_000 }).toBe(0)
  await page.waitForTimeout(8_000) // the page has asked again meanwhile, and would say that it gets no answer
  expect([seen, loads.length], 'nothing to see, and one load at a time').toEqual([0, 1])
  await loads[0]() // stopped, so the old page is still there
  await expect.poll(() => loads.length, { timeout: 40_000 }).toBe(2)
  expect(seen).toBe(0)
  await loads[1]()
  await expect(page.getByRole('heading', { name: 'Du er ikke med lenger.' })).toBeVisible()
})

test.describe('with a database that does not answer', () => {
  test.use({ databaseUrl: 'postgres://nobody:made-up@127.0.0.1:9/none' })
  test('nobody is thrown out: data gets 503, and a page says that there is no contact', async ({ page, context, barn }) => {
    await context.addCookies([{ name: 'lammevakt', value: makeKey(), url: barn.url }])
    expect(await status(context, `${barn.url}bilde/${'a'.repeat(32)}`)).toBe(503)
    const answer = await page.goto(`${barn.url}natta`)
    expect(answer!.status()).toBe(503)
    await expect(page.getByRole('heading', { name: 'Får ikke kontakt med Lammevakt.' })).toBeVisible()
    await look(page, 'uten-kontakt')
    expect(barn.log()).not.toContain('made-up')
  })

  test('a phone with the farm’s code sees the barn without a name', async ({ page, context, barn }) => {
    await context.addCookies([{ name: FARM_COOKIE, value: farmLogin(), url: barn.url }])
    await page.goto(barn.url)
    await expect(page.getByRole('button', { name: 'Se fjøset uten navn' })).toHaveCount(0)
    await page.getByLabel('Hva heter du?').fill('Ola')
    await page.getByRole('button', { name: 'Fortsett' }).tap()
    await expect(page.getByText('Får ikke kontakt med Lammevakt. Prøv igjen.')).toBeVisible()
    await look(page, 'bare-navn-uten-kontakt')
    await page.getByRole('button', { name: 'Se fjøset uten navn' }).tap()
    await expect(waiting(page)).toBeVisible()
    await page.goto(`${barn.url}natta`)
    await expect(page).toHaveURL(`${barn.url}natta`)
  })
})
