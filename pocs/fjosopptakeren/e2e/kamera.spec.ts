import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
import { chromium, expect, type Page } from '@playwright/test'
import { CODE, expectGoodPage, test, type Barn } from './barn'
import { startCamera } from './camera'

const PASSWORD = 'p&ss ord+ø%#1'
/** Where the phone meets the receiver: an address and not a name, and not 127.0.0.1, where a browser allows a page more. */
const PAGE = 'http://203.0.113.5/kamera'

/** The page on a phone where these addresses lead to these ports on this machine, and all others to `rest`. */
async function open(ports: Record<string, number>, rest: number) {
  const rules = [...Object.entries(ports).map(([address, port]) => `MAP ${address} 127.0.0.1:${port}`), `MAP * 127.0.0.1:${rest}`]
  const browser = await chromium.launch({ args: ['--no-proxy-server', `--host-resolver-rules=${rules.join(',')}`] })
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
  await page.addInitScript(() => Reflect.deleteProperty(AbortSignal, 'timeout')) // an iPhone that stops at iOS 15 has none
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto(PAGE)
  return { browser, page, asked }
}

const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name, exact: true })).toBeFocused()
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).tap()

test('the phone finds the camera by itself, and with the password its picture shows; the password goes nowhere else', async ({ barn }) => {
  const camera = await startCamera(PASSWORD)
  const receiver = Number(new URL(barn.receiver).port)
  const { browser, page, asked } = await open({ '203.0.113.5:80': receiver, '192.168.8.50:88': camera.port }, 1)
  const snapshots = () => camera.asked.filter(({ url }) => url.includes('snapPicture2'))
  try {
    expect(await page.evaluate(() => isSecureContext), 'as on the farmer’s phone').toBe(false)
    await expectGoodPage(page)
    await tap(page, 'Let etter kameraet')
    await heading(page, 'Fant kameraet')
    await expect(page.getByText(/^192\.168\.8\.50:88\. Letingen tok \d+ sek\.$/)).toBeVisible()
    await expectGoodPage(page)

    await tap(page, 'Fortsett')
    await heading(page, 'Passordet til kameraet')
    await expect(page.getByText('Passordet sendes bare til kameraet på 192.168.8.50:88. Siden og kameraet er uten kryptering.')).toBeVisible()
    await tap(page, 'Vis bilde')
    await expect(page.getByText('Ingen bilde. Feil passord, eller kameraet svarer ikke på dette.')).toBeVisible()
    expect(snapshots(), 'a camera may have an empty password').toHaveLength(1)
    await page.getByLabel('Passord', { exact: true }).fill('feil')
    await tap(page, 'Vis bilde')
    await expect.poll(() => snapshots().length).toBe(2)
    await expect(page.getByText('Ingen bilde. Feil passord, eller kameraet svarer ikke på dette.')).toBeVisible()
    await page.getByText('Annet brukernavn').tap()
    await page.getByLabel('Brukernavn').fill('') // stands for admin, as the field did
    await expectGoodPage(page)

    await page.getByLabel('Passord', { exact: true }).fill(PASSWORD)
    await tap(page, 'Vis bilde')
    await heading(page, 'Bilde fra kameraet')
    expect(snapshots()).toHaveLength(3)
    await expect(page.getByText(/^Kameraet på 192\.168\.8\.50:88 svarer på passordet\. Hentet \d\d:\d\d:\d\d\.$/)).toBeVisible()
    await expectGoodPage(page)
    expect(await page.getByRole('img', { name: 'Bilde fra kameraet' }).boundingBox(), 'edge to edge, and whole').toMatchObject({ x: 0, y: 16, width: 390, height: 292.5 })
    await tap(page, 'Nytt bilde')
    await expect.poll(() => snapshots().length).toBe(4)
    await expect(page.getByRole('button', { name: 'Nytt bilde', exact: true })).toBeVisible()

    const withPassword = asked.filter((url) => decodeURIComponent(url).includes(PASSWORD))
    expect(withPassword).toHaveLength(2)
    for (const url of withPassword) expect(url).toMatch(/^http:\/\/192\.168\.8\.50:88\/cgi-bin\/CGIProxy\.fcgi\?cmd=snapPicture2&usr=admin&pwd=/)
    for (const url of asked) expect(new URL(url).hostname, 'nobody but us and the barn’s network').toMatch(/^(203\.0\.113\.5|192\.168\.\d+\.\d+|10\.0\.0\.\d+)$/)
    expect(camera.asked.filter(({ referer }) => referer)).toEqual([])
    expect(page.url()).toBe(PAGE)
    expect(await page.evaluate(async () => [history.length, localStorage.length, sessionStorage.length, document.cookie, (await indexedDB.databases()).length])).toEqual([2, 0, 0, '', 0])

    await page.route(/snapPicture2/, (route) => route.abort())
    await tap(page, 'Nytt bilde')
    await expect(page.getByText('Får ikke hentet nytt bilde.')).toBeVisible()
    await expect(page.getByRole('img', { name: 'Bilde fra kameraet' }), 'the last picture stays').toBeVisible()
    await expectGoodPage(page)
  } finally {
    await browser.close()
    camera.stop()
  }
})

test('when nothing answers it says so within 60 seconds, and finds the cameras from the router’s number; only the one picked gets the password', async ({ barn }) => {
  test.setTimeout(100_000)
  const silent = createServer(() => {}).listen(0, '127.0.0.1') // takes the call and says nothing, as slow as an address nobody has
  await once(silent, 'listening')
  const [mine, other] = [await startCamera(PASSWORD), await startCamera(PASSWORD)]
  const receiver = Number(new URL(barn.receiver).port)
  const { browser, page, asked } = await open({ '203.0.113.5:80': receiver, '192.168.50.20:88': mine.port, '192.168.50.7:88': other.port, '192.168.50.20:8088': mine.port }, (silent.address() as AddressInfo).port)
  const type = async (address: string) => {
    await page.getByLabel('Ruter eller kamera').fill(address)
    await tap(page, 'Let igjen')
  }
  try {
    await tap(page, 'Let etter kameraet')
    await heading(page, 'Leter i fjøset')
    await expect(page.getByRole('heading', { name: 'Fant ikke noe kamera' })).toBeFocused({ timeout: 60_000 })
    await expectGoodPage(page)

    const before = asked.length
    for (const wrong of ['192.168.50', '192.186.50.20:88', '172.32.0.1', '192.168.50.256', '192.168.50.20:0']) {
      await type(wrong)
      await expect(page.getByLabel('Ruter eller kamera'), wrong).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByText('Skriv fire tall med punktum mellom, som 192.168.50.1. På nettet i fjøset begynner de med 192.168, 172 eller 10.')).toBeVisible()
    }
    expect(asked.slice(before), 'nothing is asked, least of all on the internet').toEqual([])
    await expectGoodPage(page)
    await type('https://192.168.050.020:08088') // a browser reads 020 as 16
    await heading(page, 'Fant kameraet')
    await expect(page.getByText(/^192\.168\.50\.20:8088\. /)).toBeVisible()
    expect(asked.slice(before)).toEqual(['http://192.168.50.20:8088/'])
    await tap(page, 'Skriv adressen')
    await type('192.168.50.1')
    await expect(page.getByRole('heading', { name: 'Flere svarte' })).toBeFocused({ timeout: 10_000 })
    await expectGoodPage(page)
    await expect(page.locator('#several').getByRole('button')).toHaveText(['192.168.50.7:88', '192.168.50.20:88'])
    await tap(page, '192.168.50.20:88')
    await page.getByLabel('Passord', { exact: true }).fill(PASSWORD)
    await page.route(/snapPicture2/, () => {}) // a slow camera
    await tap(page, 'Vis bilde')
    await tap(page, 'Annet kamera')
    await heading(page, 'Flere svarte')
    await page.unroute(/snapPicture2/)
    await tap(page, '192.168.50.20:88')
    await expect(page.getByLabel('Passord', { exact: true })).toHaveValue('')
    await page.getByLabel('Passord', { exact: true }).fill(PASSWORD)
    await tap(page, 'Vis bilde')
    await heading(page, 'Bilde fra kameraet')
    expect(other.asked.map(({ url }) => url)).toEqual(['/'])
  } finally {
    await browser.close()
    for (const { stop } of [mine, other]) stop()
    silent.close()
  }
})

/** From the first screen to the camera's picture. */
async function toPicture(page: Page) {
  await tap(page, 'Let etter kameraet')
  await heading(page, 'Fant kameraet')
  await tap(page, 'Fortsett')
  await page.getByLabel('Passord', { exact: true }).fill(PASSWORD)
  await tap(page, 'Vis bilde')
  await heading(page, 'Bilde fra kameraet')
}

/** The page as the farmer comes to it: from «Koble til kamera» in the app. `pass` is what the app handed over. */
async function openFromApp(barn: Barn, camera: { port: number }) {
  const app = new URL(barn.url).host
  const opened = await open({ [app]: Number(new URL(barn.url).port), '203.0.113.5:80': Number(new URL(barn.receiver).port), '192.168.8.50:88': camera.port }, 1)
  const { page } = opened
  await page.context().request.post(barn.url, { form: { code: CODE } })
  await page.goto(`${barn.url}kamera`)
  await expect(page.getByRole('status')).toHaveText('Kameraet har ikke logget inn ennå')
  let pass = ''
  await page.route('**/_serverFn/**', async (route) => { // read here: the page is gone before its answer can be asked for
    const answer = await route.fetch()
    pass ||= /203\.0\.113\.5\/kamera#([\w-]{43})/.exec(await answer.text())?.[1] ?? ''
    await route.fulfill({ response: answer })
  })
  await tap(page, 'Let etter kameraet')
  await page.waitForURL(/203\.0\.113\.5/)
  expect(pass).not.toBe('')
  return { ...opened, pass }
}

const commands = (camera: { asked: { url: string }[] }) => camera.asked.filter(({ url }) => /Ftp/.test(url)).map(({ url }) => Object.fromEntries(new URL(url, 'http://camera').searchParams))
const status = (page: Page) => page.locator('#says')
const loggedIn = (page: Page) => page.getByRole('listitem').filter({ hasText: 'Kameraet har logget inn' })

/** What «Kopier svaret» has put on the clipboard, which a page on plain HTTP can't read. */
async function copied(page: Page) {
  await tap(page, 'Kopier svaret')
  await expect(page.getByRole('button', { name: 'Kopiert', exact: true })).toBeFocused()
  const other = await page.context().newPage()
  await other.setContent('<textarea autofocus></textarea>')
  await other.locator('textarea').press('ControlOrMeta+V')
  const text = await other.locator('textarea').inputValue()
  await other.close()
  return text
}

test('one tap sends the camera our account, and the page says when it has logged in; the pass is seen nowhere', async ({ barn }) => {
  const camera = await startCamera(PASSWORD)
  const { browser, page, asked, pass } = await openFromApp(barn, camera)
  try {
    expect(page.url()).toBe(PAGE)
    expect(await page.evaluate(() => document.documentElement.outerHTML + location.href)).not.toContain(pass)
    await toPicture(page)
    await expect(status(page)).toHaveText('Erstatter opplastingen kameraet har fra før. Vi kan ikke stille den tilbake.')
    await expect(page.getByRole('link', { name: 'Bruk en PC' })).toHaveAttribute('href', `${barn.url}kamera/pc`)
    await expectGoodPage(page)
    expect(commands(camera), 'nothing before the tap').toEqual([])

    await tap(page, 'Send bilder hit')
    await expect(status(page)).toHaveText('Kameraet har logget inn', { timeout: 15_000 })
    await expect(loggedIn(page).getByRole('img', { name: 'Ferdig' })).toBeVisible()
    await expect(loggedIn(page)).toHaveText(/\d\d:\d\d$/)
    await expect(page.getByRole('listitem').filter({ hasText: 'Sendt' }).getByRole('img', { name: 'Vet ikke' }), 'sent is not done').toBeVisible()
    await expectGoodPage(page)
    // The host name the app knows, never the address the page is at.
    const to = { usr: 'admin', pwd: PASSWORD, ftpAddr: 'ftp://127.0.0.1/', ftpPort: expect.stringMatching(/^\d+$/), mode: '0' }
    expect(commands(camera)).toEqual([
      { cmd: 'setFtpConfig', ...to, userName: 'cam-1', password: 'made-up' },
      { cmd: 'testFtpServer', ...to, fptuserName: 'cam-1', ftppassword: 'made-up' },
    ])
    expect((await barn.receivedAt()).getTime(), 'it uploaded for real').toBeGreaterThan(0)

    const text = await copied(page)
    expect(text).toMatch(/^Koble til kamera\nNettleser: Mozilla.*Chrome\/\d+.*\nLetingen tok: \d+ sek\nKamera: 192\.168\.8\.50:88\nBilde: ja\nInnlogging: ja, \d sek etter trykket, etter testFtpServer$/)
    for (const url of asked) {
      expect(url, 'the pass is in no address').not.toContain(pass)
      if (decodeURIComponent(url).includes(PASSWORD)) expect(new URL(url).host).toBe('192.168.8.50:88')
    }
    expect(barn.log()).not.toContain(pass)
  } finally {
    await browser.close()
    camera.stop()
  }
})

test('60 seconds without a login it says so, «Feil passord» only when the receiver saw one, and a late login still counts', async ({ barn }) => {
  test.setTimeout(150_000)
  const camera = await startCamera(PASSWORD, 0, true)
  const { browser, page } = await openFromApp(barn, camera)
  const send = page.getByRole('button', { name: /^Send/ })
  const places = async () => {
    const found = []
    for (const width of [195, 320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      found.push(await send.evaluate((button) => button.getBoundingClientRect().top + scrollY))
    }
    return found
  }
  try {
    await toPicture(page)
    const before = await places()
    await tap(page, 'Send bilder hit')
    const tapped = Date.now()
    await expect(status(page)).toHaveText('Venter på at kameraet logger inn.')
    await expect(status(page)).toHaveText('Kameraet har ikke logget inn.', { timeout: 70_000 })
    expect(Date.now() - tapped).toBeGreaterThan(58_000)
    expect(Date.now() - tapped).toBeLessThan(63_000)
    expect(commands(camera).map(({ cmd }) => cmd)).toEqual(['setFtpConfig', 'testFtpServer'])
    await expect(loggedIn(page).getByRole('img', { name: 'Ikke ennå' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Bruk en PC' })).toBeVisible()
    expect(await places()).toEqual(before)
    await expectGoodPage(page)
    expect(await copied(page)).toMatch(/Innlogging: nei$/)

    barn.logIn('mistyped')
    await expect(status(page)).toHaveText('Kameraet har ikke logget inn. Feil passord: Lammevakt godtok ikke det kameraet brukte.', { timeout: 15_000 })
    expect(await places()).toEqual(before)
    await expectGoodPage(page)
    barn.silence()
    await expect(status(page)).toHaveText('Får ikke kontakt med Lammevakt, så vi vet ikke om kameraet har logget inn.', { timeout: 15_000 })
    expect(await places()).toEqual(before)
    barn.wake()
    barn.logIn()
    await expect(status(page)).toHaveText('Kameraet har logget inn', { timeout: 15_000 })
  } finally {
    await browser.close()
    camera.stop()
  }
})

test('without a valid pass the picture shows as before, and the camera is sent nothing, also when the time runs out before the tap', async ({ barn }) => {
  const camera = await startCamera(PASSWORD)
  const { browser, page } = await openFromApp(barn, camera)
  try {
    await toPicture(page)
    await page.route('**/kamera/pass', (route) => route.fulfill({ status: 401 }))
    await tap(page, 'Send bilder hit')
    await expect(status(page)).toHaveText('Tiden er ute. Åpne siden på nytt fra «Koble til kamera» i appen.')
    await expect(page.getByRole('button', { name: 'Send bilder hit' })).toHaveCount(0)
    await page.unroute('**/kamera/pass')

    await page.goto('about:blank')
    await page.goto(`${PAGE}#made-up`)
    expect(page.url()).toBe(PAGE)
    await toPicture(page)
    await expect(page.getByRole('button', { name: 'Nytt bilde' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send bilder hit' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Bruk en PC' })).toHaveCount(0)
    expect(commands(camera)).toEqual([])
  } finally {
    await browser.close()
    camera.stop()
  }
})
