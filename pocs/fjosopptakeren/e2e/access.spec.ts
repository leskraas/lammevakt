import { randomBytes } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { askDoor, expectGoodPage, joinAs, KEY, ownersLink, test } from './barn'

test.use({ letIn: false })

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name, level: 2 })
const tap = () => randomBytes(32).toString('base64url')
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })
/** «Fjøset» before the first picture: whatever it says, it is not one of the way in's pages. */
const expectIn = (page: Page, url: string) => expect(page).toHaveURL(url)

test('every address but the invitation page is shut to a stranger, also with a made-up login', async ({ barn, playwright, browser }) => {
  const inside = await (await browser.newContext()).newPage()
  const ola = await joinAs(inside.request, barn.url, 'Ola')
  await barn.upload(inside, '#345')
  const asked = ['/bilde/', '/_serverFn/'].map((part) => inside.waitForResponse((answer) => answer.url().includes(part)))
  await inside.goto(barn.url)
  const answers = await Promise.all(asked)
  expect(answers.map((answer) => answer.status())).toEqual([200, 200])

  for (const cookie of ['', 'lammevakt=made-up', `lammevakt=${tap()}`, `fjosopptakeren=${tap()}`, `lammevakt-bank=${tap()}`, 'lammevakt-senere=ja']) {
    const stranger = await playwright.request.newContext({ extraHTTPHeaders: { cookie } })
    for (const answer of answers) {
      const got = await stranger.get(answer.url(), { headers: { ...answer.request().headers(), cookie } })
      expect([got.status(), await got.text()], answer.url()).toEqual([401, ''])
    }
    for (const path of ['', 'natta', 'tall', 'merkinger', 'varsler', 'folk', 'folk/inviter', 'folk/pc', 'slipp-inn', 'kamera', 'inn/', 'inn/hvem', 'inn/x', 'INN', '/inn', 'finnes-ikke', 'invitasjon', 'bilde/x', '_serverFn/x', 'access']) {
      const got = await stranger.get(barn.url + path, { headers: { accept: 'text/html' }, maxRedirects: 0 })
      if (got.status() === 307 || got.status() === 308 || got.status() === 301) continue // written another way, and then asked for again
      expect(got.status(), path).toBe(401)
      expect(await got.text(), path).not.toMatch(/_serverFn|<script/)
    }
    for (const method of ['HEAD', 'PUT', 'DELETE', 'OPTIONS', 'POST']) expect((await stranger.fetch(`${barn.url}inn`, { method })).status(), method).toBe(401)
    for (const headers of [{ authorization: '' }, { authorization: `Bearer ${KEY}x` }, { authorization: KEY }]) expect((await stranger.post(`${barn.url}invitasjon`, { headers })).status()).toBe(401)
    // The key opens only what is named for the receiver, and typing the code lets nobody in.
    expect((await stranger.get(barn.url, { headers: { authorization: `Bearer ${KEY}` } })).status()).toBe(401)
    const typed = await stranger.post(barn.url, { form: { code: 'lam-eksempel' }, maxRedirects: 0 })
    expect([typed.status(), typed.headers()['set-cookie']]).toEqual([401, undefined])
    await stranger.dispose()
  }
  expect((await inside.request.post(`${barn.url}invitasjon`, { headers: ola })).status(), 'no phone opens the receiver’s address').toBe(401)
  for (const origin of ['https://elsewhere.example', 'null', '']) {
    expect((await askDoor(inside.request, barn.url, 'svar', {}, { ...ola, origin })).status(), 'another site can’t ask for a phone that is in').toBe(403)
  }
  for (const [what, data, status] of [['bli-med', { name: 'Per', tap: tap() }, 401], ['svar', {}, 401], ['bli-med', { name: ' \u200b ', tap: tap() }, 400], ['bank', { device: 'x' }, 400], ['constructor', {}, 401], ['hvem', { token: 'x'.repeat(5_000) }, 400]] as const) {
    const stranger = await playwright.request.newContext()
    expect((await askDoor(stranger, barn.url, what, data)).status(), what).toBe(status)
    await stranger.dispose()
  }
})

test('an invitation lets one person in with a tap and a name, once, is not used up by looking, and is found nowhere', async ({ page, barn, browser, context, playwright }) => {
  const link = await ownersLink(page.request, barn.url)
  const token = link.split('#')[1]
  const preview = await playwright.request.newContext()
  for (let i = 0; i < 3; i++) expect((await preview.get(link)).status()).toBe(200)
  expect(await (await askDoor(preview, barn.url, 'hvem', { token })).json()).toEqual({ state: 'invited', by: null })

  const sent: string[] = []
  page.on('request', (request) => sent.push(request.url()))
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Se fjøset fra senga.' })).toBeVisible()
  await expectGoodPage(page)
  await page.getByLabel('Hva heter du?').fill('  Ola ')
  await page.getByRole('button', { name: 'Bli med' }).tap()
  await expectIn(page, barn.url)
  const cookie = (await context.cookies()).find(({ name }) => name === 'lammevakt')!
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' })
  expect(cookie.expires * 1000 - Date.now()).toBeGreaterThan(390 * 86_400_000)

  const other = await (await browser.newContext()).newPage()
  await other.goto(link)
  await expect(heading(other, 'Lenka virker ikke lenger.')).toBeVisible()
  await expectGoodPage(other)
  expect(await (await askDoor(other.request, barn.url, 'bli-med', { token, name: 'Per', tap: tap() })).json()).toEqual({ state: 'used' })
  await other.goto(barn.url)
  await expect(heading(other, 'Se fjøset fra senga.')).toBeVisible()

  for (const secret of [KEY, token, cookie.value]) for (const place of [barn.log(), sent.join()]) expect(place.includes(secret), 'a secret got out').toBe(false)
})

test('the same tap again gets in when its answer was lost, and two at once give one person', async ({ page, barn, playwright }) => {
  const [phone, thief] = await Promise.all([1, 2].map(() => playwright.request.newContext()))
  const token = (await ownersLink(phone, barn.url)).split('#')[1]
  const mine = { token, name: 'Kari', tap: tap() }
  const answers = await Promise.all([1, 2, 3].map(() => askDoor(phone, barn.url, 'bli-med', mine)))
  expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual(Array(3).fill({ state: 'in' }))
  expect(await (await askDoor(thief, barn.url, 'bli-med', { ...mine, tap: tap() })).json()).toEqual({ state: 'used' })
  // The last answer has the access, and the ones that were lost have none.
  const got = await Promise.all(answers.map(async (answer) => (await thief.get(barn.url, { headers: { cookie: answer.headers()['set-cookie'].split(';')[0] } })).status()))
  expect(got.sort()).toEqual([200, 401, 401])
  await page.goto(barn.url)
  await joinAs(page.request, barn.url, 'Ola')
  await page.goto(`${barn.url}folk`)
  await expect(page.getByRole('button', { name: 'Fjern Kari' })).toHaveCount(1)
})

test('«Fjern» shuts a person out at the next request in every tab, also with an invitation they made before, and «Angre» lets them in again', async ({ page, barn, browser }) => {
  const ola = await joinAs(page.request, barn.url, 'Ola')
  await page.goto(`${barn.url}folk`)
  await expect(page.getByText('Den siste som er med, kan ikke fjernes.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Fjern/ })).toHaveCount(0)

  const kari = await browser.newContext()
  const kariHas = await joinAs(kari.request, barn.url, 'Kari')
  const tabs = [await kari.newPage(), await kari.newPage()]
  await tabs[0].goto(barn.url)
  await tabs[1].goto(`${barn.url}folk/inviter`)
  await expect(tabs[1].getByRole('img', { name: 'Kode med invitasjonen' })).toBeVisible()
  await kari.grantPermissions(['clipboard-read', 'clipboard-write'])
  await tabs[1].evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await tabs[1].getByRole('button', { name: 'Send lenke i stedet' }).tap()
  await expect(tabs[1].getByRole('button', { name: 'Lenka er kopiert' })).toBeVisible()
  const karisLink = await tabs[1].evaluate(() => navigator.clipboard.readText())
  expect(await (await askDoor(page.request, barn.url, 'hvem', {}, ola)).json()).toEqual({ state: 'in' })
  expect((await kari.request.get(barn.url, { headers: kariHas })).status()).toBe(200)

  await page.reload()
  await expect(row(page, 'Ola')).toContainText('Denne')
  await expect(row(page, 'Kari')).toContainText('Ble med i dag')
  await expectGoodPage(page)
  await expect(page.getByRole('link', { name: 'Inviter noen' }), 'dark on the light button, which axe can’t judge').toHaveCSS('color', 'rgb(11, 14, 16)')
  await row(page, 'Kari').getByRole('button', { name: 'Fjern Kari' }).tap()
  await expect(row(page, 'Kari')).toContainText('Fjernet. Ser ikke fjøset lenger')
  await expectGoodPage(page)
  expect((await kari.request.get(barn.url, { headers: kariHas })).status()).toBe(401)
  await expect(heading(tabs[0], 'Du er ikke med lenger.'), '«Fjøset» gives way by itself').toBeVisible({ timeout: 15_000 })
  await expectGoodPage(tabs[0])
  const stranger = await (await browser.newContext()).newPage()
  await stranger.goto(karisLink)
  await expect(heading(stranger, 'Lenka virker ikke lenger.')).toBeVisible()

  await row(page, 'Kari').getByRole('button', { name: 'Angre fjerning av Kari' }).tap()
  await expect(row(page, 'Kari')).toContainText('Ble med i dag')
  await tabs[0].goto(barn.url)
  await expectIn(tabs[0], barn.url)
})

test('two who remove each other at once can’t leave the farm without anybody', async ({ page, barn, browser }) => {
  const kari = await (await browser.newContext()).newPage()
  const has = [await joinAs(page.request, barn.url, 'Ola'), await joinAs(kari.request, barn.url, 'Kari')]
  await Promise.all([page, kari].map((one) => one.goto(`${barn.url}folk`)))
  const buttons = [page.getByRole('button', { name: 'Fjern Kari' }), kari.getByRole('button', { name: 'Fjern Ola' })]
  await Promise.all(buttons.map((button) => expect(button).toBeVisible()))
  await Promise.all(buttons.map((button) => button.tap()))
  await expect(page.getByText(/^Fjernet\.|^Du er ikke med lenger\.$/)).toBeVisible({ timeout: 15_000 })
  const left = await Promise.all(has.map(async (headers) => (await page.request.get(barn.url, { headers })).status()))
  expect(left.sort()).toEqual([200, 401])
})

test('a removal the receiver has not heard of says so, and is done when it has', async ({ page, barn, playwright }) => {
  test.slow()
  const kari = await playwright.request.newContext()
  await joinAs(page.request, barn.url, 'Ola')
  const headers = await joinAs(kari, barn.url, 'Kari')
  expect((await kari.get(barn.url, { headers })).status()).toBe(200)
  await page.goto(`${barn.url}folk`)
  await expect(row(page, 'Kari')).toBeVisible()
  barn.silence()
  await row(page, 'Kari').getByRole('button', { name: 'Fjern Kari' }).tap()
  await expect(row(page, 'Kari')).toContainText('Kari er ikke fjernet ennå.', { timeout: 15_000 })
  await expectGoodPage(page)
  expect((await kari.get(barn.url, { headers })).status(), 'the database says no meanwhile').toBe(401)
  barn.wake()
  await row(page, 'Kari').getByRole('button', { name: 'Prøv igjen' }).tap()
  await expect(row(page, 'Kari')).toContainText('Fjernet. Ser ikke fjøset lenger', { timeout: 15_000 })
  expect((await kari.get(barn.url, { headers })).status()).toBe(401)
})

test('a PC gets in with a yes from a phone that is in, with the same number on both, and a no keeps it out', async ({ page, barn, browser }) => {
  const ola = await joinAs(page.request, barn.url, 'Ola')
  const pc = await (await browser.newContext({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } })).newPage()
  const ids: string[] = []
  pc.on('response', async (answer) => { if (answer.url().endsWith('/inn/bank')) ids.push((await answer.json().catch(() => ({}))).id) })
  await pc.goto(barn.url)
  await pc.getByRole('button', { name: 'Er du alt med?' }).click()
  await expect(pc.getByRole('img', { name: 'Kode å peke på med telefonen' })).toBeVisible()
  await expectGoodPage(pc)

  await page.goto(`${barn.url}slipp-inn#${ids.at(-1)}`)
  await expect(heading(page, 'Slippe inn denne PC-en?')).toBeVisible()
  await expectGoodPage(page)
  await expect(heading(pc, 'Si ja på telefonen.')).toBeVisible()
  expect(await pc.locator('.lv-big').innerText()).toBe(await page.locator('.lv-big').innerText())
  await page.getByRole('button', { name: 'Nei' }).tap()
  await expect(heading(pc, 'Du ble ikke sluppet inn.')).toBeVisible()
  expect((await pc.request.get(barn.url)).status()).toBe(401)
  const [first] = ids
  expect(await (await askDoor(page.request, barn.url, 'svar', { id: first, answer: 'yes' }, ola)).json(), 'a no is the last word').toEqual({ stored: false })

  await pc.getByRole('button', { name: 'Vis koden igjen' }).click()
  await expect.poll(() => ids.at(-1)).not.toBe(first)
  await expect(pc.getByRole('img', { name: 'Kode å peke på med telefonen' })).toBeVisible()
  await page.goto('about:blank')
  await page.goto(`${barn.url}slipp-inn#${ids.at(-1)}`)
  await page.getByRole('button', { name: 'Slipp inn' }).tap()
  await expectIn(pc, barn.url)
  await page.goto(`${barn.url}folk`)
  await expect(page.getByRole('list').getByRole('listitem'), 'the PC is Ola too').toHaveCount(1)
})

test('the app on the Home Screen comes in when Safari on the same network says yes, and no other network is asked', async ({ page, barn, browser }) => {
  const ola = await joinAs(page.request, barn.url, 'Ola')
  const standalone = (value: boolean) => `Object.defineProperty(navigator, 'standalone', { value: ${value} })`
  const home = await browser.newContext()
  await home.addInitScript(standalone(true))
  const app = await home.newPage()
  await app.goto(barn.url)
  await expect(heading(app, 'Åpne Lammevakt i Safari og si ja der.')).toBeVisible()
  await expect(app.locator('.lv-big')).toBeVisible()
  await expect(app.getByRole('button')).toHaveCount(0)
  await expectGoodPage(app)
  const number = await app.locator('.lv-big').innerText()
  const far = await askDoor(page.request, barn.url, 'svar', {}, { ...ola, 'x-forwarded-for': '198.51.100.7' })
  expect(await far.json()).toEqual({ knock: null })

  await page.addInitScript(standalone(false))
  await page.goto(barn.url)
  await expect(heading(page, `Står det ${number} på Hjem-skjermen?`)).toBeVisible()
  await expectGoodPage(page)
  await page.getByRole('button', { name: 'Ja, slipp inn' }).tap()
  await expectIn(app, barn.url)
})

test('at most 20 wait at a time, and 5 from one network', async ({ barn, playwright }) => {
  const states: string[] = []
  for (let i = 0; i < 24; i++) {
    const one = await playwright.request.newContext()
    // The last three places of an IPv6 address are the phone's own.
    const answer = await askDoor(one, barn.url, 'bank', { device: 'pc' }, { 'x-forwarded-for': `2001:db8:0:${Math.floor(i / 6)}::${i + 1}` })
    states.push((await answer.json()).state)
    await one.dispose()
  }
  expect(states.map((state) => (state === 'waiting' ? '.' : 'x')).join('')).toBe('.....x.....x.....x.....x')
  const late = await askDoor(await playwright.request.newContext(), barn.url, 'bank', { device: 'pc' }, { 'x-forwarded-for': '203.0.113.9' })
  expect(await late.json()).toEqual({ state: 'full' })
})

test.describe('a phone that is in with the farm’s code', () => {
  test.use({ letIn: 'farm' })

  test('stays in, is asked only for a name, and can then be removed alone', async ({ page, barn, context, playwright }) => {
    await barn.upload(page, '#345')
    const data = page.waitForResponse((answer) => answer.url().includes('/_serverFn/'))
    await context.addCookies([{ name: 'lammevakt-senere', value: 'ja', url: barn.url }])
    await page.goto(barn.url)
    expect((await data).status(), 'its pictures go on meanwhile').toBe(200)
    await context.clearCookies({ name: 'lammevakt-senere' })
    expect((await askDoor(page.request, barn.url, 'svar', {})).status(), 'without a name it lets nobody in').toBe(401)

    await page.goto(`${barn.url}natta`)
    await expect(heading(page, 'Du er alt inne.')).toBeVisible()
    await expectGoodPage(page)
    await page.getByLabel('Hva heter du?').fill('Mads')
    await page.getByRole('button', { name: 'Fortsett' }).tap()
    await expectIn(page, barn.url)
    expect((await context.cookies()).map(({ name }) => name)).toEqual(['lammevakt'])
    const ola = await playwright.request.newContext()
    await joinAs(ola, barn.url, 'Ola')
    await page.goto(`${barn.url}folk`)
    await expect(row(page, 'Mads')).toContainText('Denne')
    await expect(row(page, 'Ola')).toBeVisible()
  })

  test('is out when the farm has no code any more, and no fault is in the log', async ({ page, barn }) => {
    await barn.changeCode('')
    await page.goto(barn.url)
    await expect(heading(page, 'Se fjøset fra senga.')).toBeVisible()
    expect(barn.log()).not.toContain('FARM_CODE')
  })

  test.describe('and no database', () => {
    test.use({ databaseUrl: '' })
    test('goes on without a name', async ({ page, barn }) => {
      await page.goto(barn.url)
      await page.getByLabel('Hva heter du?').fill('Mads')
      await page.getByRole('button', { name: 'Fortsett' }).tap()
      await expect(page.getByText('Navnet er ikke lagret.')).toBeVisible()
      await page.getByRole('button', { name: 'Se fjøset uten navn' }).tap()
      await expectIn(page, barn.url)
    })
  })
})

test.describe('without a database', () => {
  test.use({ databaseUrl: '', letIn: true })
  test('the receiver alone keeps a phone in, and with neither to ask nobody is thrown out', async ({ page, barn, playwright }) => {
    expect((await page.request.get(barn.url)).status()).toBe(200)
    barn.silence()
    const got = await page.request.get(barn.url, { headers: { accept: 'text/html' } })
    expect(got.status()).toBe(503)
    await page.goto(barn.url)
    await expect(heading(page, 'Får ikke kontakt med Lammevakt.')).toBeVisible()
    await expectGoodPage(page)
    expect((await (await playwright.request.newContext()).get(barn.url)).status(), 'one with nothing is still a stranger').toBe(401)
    barn.wake()
    await page.getByRole('link', { name: 'Prøv igjen' }).tap()
    await expect(heading(page, 'Får ikke kontakt med Lammevakt.')).toHaveCount(0)
  })
})
