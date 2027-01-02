import { writeFileSync } from 'node:fs'
import { expect, type Browser, type Page } from '@playwright/test'
import { FARM_COOKIE, farmLogin, KEY, test as base, type Barn } from '../e2e/barn'
import { startCamera } from '../e2e/camera'
import { deliver, giveSubscription } from '../e2e/push'
import { cabin, ewe, eweTurned, eweWithLamb } from '../src/example/pictures'
import { NIGHT } from '../src/example/night'
import { browserWith, DEVICES, NOW, open, setTime, shoot, stillServer } from './screens'

/** A name of its own, which a browser trusts as it trusts this machine, so that the login and the alerts work over HTTP. */
const APP = 'http://lammevakt.localhost'
/** What the receiver is called on the PC's steps, and the port the farm's has. */
const RECEIVER = 'https://mottak.lammevakt.example'
const SECOND = 1_000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE

/** The app's server with a clock that is set, and a receiver that it knows by a name and not by this run's own ports. */
const test = base.extend<{ serverClock: string }>({
  serverClock: async ({}, use, info) => {
    const file = info.outputPath('clock')
    writeFileSync(file, NOW)
    await use(file)
  },
  preload: async ({ serverClock }, use) => use(`${stillServer(serverClock)}
const real = process.env.RECEIVER_URL, ask = fetch
process.env.RECEIVER_URL = '${RECEIVER}'
globalThis.fetch = async (url, options) => {
  const asked = String(url), answer = await ask(asked.replace('${RECEIVER}', real), options)
  if (!asked.startsWith('${RECEIVER}') || !asked.endsWith('/setup') || !answer.ok) return answer
  const said = await answer.json()
  return Response.json({ ...said, ftp: { ...said.ftp, port: 21 } }, { headers: answer.headers })
}`),
})
test.use({ letIn: false, watches: true })

const portOf = (address: string) => Number(new URL(address).port)
const secretOf = async (barn: Barn) => new URL(await barn.invite()).hash
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click()
const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible()

/** Opens an invitation, and goes in with this name. */
async function join(page: Page, secret: string, name: string) {
  await page.goto(`${APP}/inn${secret}`)
  await page.getByLabel('Hva heter du?').fill(name)
  await button(page, 'Bli med')
  await page.waitForURL(`${APP}/`)
}

/** A drawn picture as the camera's JPEG, which says that it is no real barn. */
async function drawn(page: Page, src: string) {
  const picture = await page.evaluate(async (src) => {
    const image = Object.assign(new Image(), { src })
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), pen = canvas.getContext('2d')!
    pen.drawImage(image, 0, 0, 1280, 720)
    pen.fillStyle = '#fff'
    pen.font = '28px sans-serif'
    pen.fillText('Tegnet eksempel, ikke et ekte fjøs', 40, 640)
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]
  }, src)
  return Buffer.from(picture, 'base64')
}

/** Seven days of pictures, with a gap at 02:33 in the last night. The last one comes as the camera sends it, 8 seconds ago. */
async function fill(barn: Barn, page: Page) {
  const [one, other, lamb] = [await drawn(page, ewe().src), await drawn(page, eweTurned().src), await drawn(page, eweWithLamb().src)]
  const now = Date.parse(NOW), last = now - 8 * SECOND, born = Date.parse('2027-04-07T03:14:00+02:00')
  const isGap = (at: number) => at > Date.parse('2027-04-07T02:33:00+02:00') && at < Date.parse('2027-04-07T02:46:00+02:00')
  for (let from = last - 7 * 24 * HOUR; from < last; from += HOUR / 2) {
    const times = Array.from({ length: 60 }, (_, i) => from + i * 30 * SECOND).filter((at) => !isGap(at))
    const picture = from >= born ? lamb : Math.round((last - from) / (HOUR / 2)) % 3 ? one : other
    barn.fill(picture, times)
  }
  barn.setClock(new Date(last).toISOString())
  barn.send(lamb)
  barn.setClock(NOW)
}

for (const device of DEVICES) {
  const start = (barn: Barn): Promise<Browser> => browserWith({ 'lammevakt.localhost:80': portOf(barn.url) })

  test(`the farm with its camera, ${device}`, async ({ barn, serverClock }) => {
    const browser = await start(barn)
    const phone = async () => (await open(browser, device)).newPage()
    try {
      const ola = await phone()
      await fill(barn, ola)
      const alerts = await giveSubscription(ola.context(), barn, '/ola')

      // The way in.
      await ola.goto(`${APP}/inn${await secretOf(barn)}`)
      await see(ola, 'Hva heter du?')
      await shoot(ola, 'velkommen', 'ny', { go: { 'Bli med': 'fjoset', 'Se en natt': 'eks' } })
      await join(ola, await secretOf(barn), 'Ola')
      await see(ola, 'siden siste bilde')
      await see(ola, /Hull 02:3/)
      await shoot(ola, 'fjoset', 'full', { go: { 'Lam født nå': '.merket' } })

      // Marks.
      for (const [ten, mark] of [['01:10', 'Lam født'], ['01:50', 'Lam født'], ['01:40', 'Måtte hjelpe']]) {
        await ola.goto(`${APP}/natta/2027-04-07T${ten}Z`)
        await see(ola, /^Bilde 1 av/)
        if (ten === '01:10') await shoot(ola, 'bilder')
        await button(ola, new RegExp(mark))
        await see(ola, 'Angre')
      }
      await ola.goto(APP)
      await see(ola, 'siden siste bilde')
      await button(ola, /Lam født nå/)
      await see(ola, 'Angre')
      await expect(ola.locator('.lv-edge')).toHaveCount(0)
      await shoot(ola, 'fjoset', 'merket', { go: { Angre: '.full' } })

      // The night and the numbers.
      await ola.goto(`${APP}/natta`)
      await expect(ola.locator('.lv-tall')).toHaveCount(4) // the marks are here
      await shoot(ola, 'natta')
      await ola.goto(`${APP}/merkinger`)
      await see(ola, /^Måtte hjelpe/)
      await shoot(ola, 'merkinger')
      await ola.goto(`${APP}/tall`)
      await see(ola, 'I dag')
      await shoot(ola, 'tall')

      // The camera.
      await ola.goto(`${APP}/kameraet`)
      await see(ola, 'For 8 sek siden')
      await shoot(ola, 'kamera-status')
      await ola.goto(`${APP}/kamera`)
      await see(ola, 'Bilde er kommet')
      await expect(ola.getByRole('img', { name: 'Ferdig' })).toHaveCount(2)
      await shoot(ola, 'kamera-koble', 'full', { go: { 'Let etter kameraet': 'kamera-leter' } })
      await ola.goto(`${APP}/kamera/pc`)
      await see(ola, device === 'mobile' ? 'lammevakt.localhost/kamera/pc' : 'Steg 1 av 5')
      if (device === 'mobile') await expect(ola.getByRole('img', { name: 'Ferdig' })).toHaveCount(2)
      await shoot(ola, 'kamera-pc')
      for (const step of [1, 2, 3, 4, 5]) {
        await ola.goto(`${APP}/kamera/pc?steg=${step}`)
        await see(ola, `Steg ${step} av 5`)
        if (step === 2) await see(ola, 'ftp://mottak.lammevakt.example')
        if (step === 5) await expect(ola.getByRole('img', { name: 'Ferdig' })).toHaveCount(2)
        await shoot(ola, 'kamera-pc', `steg-${step}`)
      }

      // Alerts.
      await ola.goto(`${APP}/varsler`)
      await see(ola, 'Varsler er av.')
      await see(ola, /på 10.min/)
      await shoot(ola, 'varsler', 'full', { go: { 'Slå på varsler': '.paa' } })
      await button(ola, 'Slå på varsler')
      await see(ola, 'Prøvevarsel sendt 06:12')
      await expect(ola.locator('.lv-edge')).toHaveCount(0)
      await shoot(ola, 'varsler', 'paa', { go: { 'Slå av varsler': '.full' } })
      const shut = await open(browser, device)
      await shut.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'denied' }))
      const per = await shut.newPage()
      await join(per, await secretOf(barn), 'Per')
      await per.goto(`${APP}/varsler`)
      await see(per, /har sperret varsler/)
      await shoot(per, 'varsler', 'sperret')

      // The people.
      await ola.goto(`${APP}/folk/inviter`)
      await expect(ola.getByRole('img', { name: 'QR-kode med invitasjonen' })).toBeVisible()
      await shoot(ola, 'folk-inviter')
      const link = await ola.evaluate(() => new Promise<string>((shared) => { // what the phone's own sheet would be given
        Object.assign(navigator, { canShare: () => true, share: async ({ url }: { url: string }) => shared(url) })
        for (const button of document.querySelectorAll('button')) if (button.textContent === 'Send lenke i stedet') button.click()
      }))
      const kari = await phone()
      await kari.goto(link)
      await see(kari, 'Ola vil ha deg med i fjøset.')
      await shoot(kari, 'velkommen', 'invitert', { go: { 'Bli med': 'fjoset' } })
      await join(kari, new URL(link).hash, 'Kari')
      const late = await phone()
      await late.goto(link)
      await see(late, 'Lenka virker ikke lenger.')
      await shoot(late, 'lenke-brukt', 'full', { go: { 'Er du alt med?': 'alt-med', 'Se en natt': 'eks' } })
      await ola.goto(`${APP}/folk`)
      await see(ola, 'Kari')
      await shoot(ola, 'folk', 'full', { go: { 'Fjern: Kari': '.fjernet' } })
      await button(ola, 'Fjern: Kari')
      await see(ola, 'Er ikke med lenger')
      await shoot(ola, 'folk', 'fjernet', { go: { 'Angre: Kari': '.full' } })
      await kari.goto(APP)
      await see(kari, 'Du er ikke med lenger.')
      await shoot(kari, 'ute', 'full', { go: { 'Se en natt': 'eks' } })
      await ola.goto(`${APP}/folk/pc`)
      await see(ola, 'Slik kommer du inn der, som deg selv.')
      await shoot(ola, 'pc-ny')
      await ola.goto(`${APP}/garden`)
      await see(ola, 'Sender')
      await see(ola, /Per/)
      await shoot(ola, 'garden')

      // A device that waits for a yes.
      const stranger = await phone()
      await stranger.goto(APP)
      await see(stranger, 'Se fjøset fra senga.')
      await shoot(stranger, 'velkommen', 'full', { go: { 'Er du alt med?': 'alt-med', 'Se en natt': 'eks' } })
      const knock = stranger.waitForResponse((answer) => answer.url().endsWith('/inn/bank'))
      await button(stranger, 'Er du alt med?')
      const { id } = await (await knock).json()
      await expect(stranger.getByRole('img', { name: /^QR-kode/ })).toBeVisible()
      await shoot(stranger, 'alt-med')
      await ola.goto('about:blank') // else only what is after # changes
      await ola.goto(`${APP}/slipp-inn#${id}`)
      await see(ola, /^Slippe inn denne/)
      await shoot(ola, 'slipp-inn', 'full', { go: { 'Slipp inn': 'fjoset' } })
      await see(stranger, 'Si ja på telefonen.')
      await shoot(stranger, 'alt-med', 'tall')
      const home = await open(browser, device)
      await home.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
      const icon = await home.newPage()
      await icon.goto(`${APP}/inn`)
      await see(icon, 'Åpne Lammevakt i Safari og si ja der.')
      await shoot(icon, 'hjem')
      const before = await open(browser, device)
      await before.addCookies([{ name: FARM_COOKIE, value: farmLogin(), url: APP }])
      const old = await before.newPage()
      await old.goto(APP)
      await see(old, 'Du er alt inne.')
      await shoot(old, 'bare-navn', 'full', { go: { Fortsett: 'fjoset' } })

      // The example night.
      await ola.goto(`${APP}/se-en-natt`)
      for (const [i, moment] of NIGHT.entries()) {
        const state = (n: number) => (n ? `steg-${n + 1}` : 'full')
        await expect(ola.getByRole('status').filter({ hasText: `Steg ${i + 1} av 8.` })).toHaveCount(1)
        await expect(ola.locator('.lv-layer')).toHaveCount(1)
        const next = ola.locator('.lv-foot button').last()
        const words = (await next.textContent())!
        await shoot(ola, 'eks', state(i), { go: i === NIGHT.length - 1 ? { Tilbake: 'garden', 'Se den igjen': '.full', Avslutt: 'garden' } : { [words]: `.${state(i + 1)}`, Avslutt: 'garden' } })
        if (i === NIGHT.length - 1) break
        await next.click()
        if ('take' in moment) await ola.locator('.lv-foot button').last().click()
      }

      // No contact, for 6 seconds.
      await ola.goto(APP)
      await see(ola, 'siden siste bilde')
      await ola.context().route('**/_serverFn/**', (route) => route.abort())
      const failed = ola.waitForEvent('requestfailed')
      await failed
      await setTime(ola.context(), new Date(Date.parse(NOW) + 6 * SECOND).toISOString())
      await see(ola, 'Får ikke kontakt med Lammevakt.')
      await shoot(ola, 'fjoset', 'ingen-kontakt')
      await ola.context().unroute('**/_serverFn/**')

      // The pictures stop. The phone is alerted after 10 minutes, and the farmer looks three minutes later.
      const at = (minutes: number) => new Date(Date.parse(NOW) + minutes * MINUTE).toISOString()
      await ola.goto('about:blank')
      await setTime(ola.context(), at(10))
      writeFileSync(serverClock, at(10))
      barn.setClock(at(10))
      await expect.poll(() => alerts.got().filter(({ tag }) => tag === 'gap').length).toBe(1)
      await ola.goto(`${APP}/garden`)
      await deliver(ola, alerts.got().find(({ tag }) => tag === 'gap')!)
      writeFileSync(serverClock, at(13))
      barn.setClock(at(13))
      await setTime(ola.context(), at(13))
      await ola.goto(APP)
      await see(ola, 'Varsel sendt 06:22')
      await shoot(ola, 'fjoset-blind')
      await ola.goto(`${APP}/kameraet`)
      await see(ola, 'Ingen bilder siden 06:12.')
      await shoot(ola, 'kamera-status', 'ingen-bilder')
    } finally {
      await browser.close()
    }
  })

  test(`the first day, without a camera, ${device}`, async ({ barn }) => {
    const browser = await start(barn)
    try {
      barn.setClock(NOW)
      const page = await (await open(browser, device)).newPage()
      await join(page, await secretOf(barn), 'Ola')
      for (const [path, id, words] of [
        ['/', 'fjoset', 'Kameraet er ikke koblet til.'],
        ['/natta', 'natta', 'Ingen bilder ennå'],
        ['/merkinger', 'merkinger', /^Trykk «Lam født nå»/],
        ['/tall', 'tall', /^Ingen bilder ennå/],
        ['/kameraet', 'kamera-status', 'Kameraet er ikke koblet til.'],
        ['/kamera', 'kamera-koble', /^Kameraet har ikke logget inn ennå/],
      ] as const) {
        await page.goto(`${APP}${path}`)
        await see(page, words)
        await shoot(page, id, 'tom', { go: id === 'kamera-koble' ? { 'Let etter kameraet': 'kamera-leter' } : {} })
      }
    } finally {
      await browser.close()
    }
  })

  test(`the receiver's page that finds the camera, ${device}`, async ({ barn, request }) => {
    const password = 'made-up', camera = await startCamera(password)
    const at = (ports: Record<string, number>) => browserWith({ '203.0.113.5:80': portOf(barn.receiver), ...ports })
    const [browser, alone] = [await at({ '192.168.8.50:88': camera.port }), await at({})]
    try {
      barn.setClock(NOW)
      const openPage = async (browser: Browser) => {
        const answer = await request.post(`${barn.receiver}/cameras/cam-1/pass`, { headers: { authorization: `Bearer ${KEY}` }, data: { host: '127.0.0.1', app: APP } })
        const context = await open(browser, device)
        await context.addInitScript(() => { performance.now = () => 0 }) // it says how long the search took
        const page = await context.newPage()
        await page.goto(`http://203.0.113.5/kamera#${(await answer.json()).pass}`)
        return page
      }
      const page = await openPage(browser)
      await shoot(page, 'kamera-leter', 'full', { go: { 'Let etter kameraet': '.funnet' } })
      await button(page, 'Let etter kameraet')
      await see(page, 'Fant kameraet')
      await shoot(page, 'kamera-leter', 'funnet', { go: { Fortsett: 'kamera-passord' } })
      await button(page, 'Fortsett')
      await see(page, 'Passordet til kameraet')
      await shoot(page, 'kamera-passord', 'full', { go: { 'Vis bilde': 'kamera-ser', 'Annet kamera': 'kamera-leter' } })
      await page.getByLabel('Passord', { exact: true }).fill(password)
      await button(page, 'Vis bilde')
      await see(page, 'Bilde fra kameraet')
      await shoot(page, 'kamera-ser', 'full', { go: { 'Send bilder hit': '.logget-inn' } })
      await button(page, 'Send bilder hit')
      await expect(page.locator('#says')).toHaveText('Kameraet har logget inn')
      await shoot(page, 'kamera-ser', 'logget-inn')

      const other = await openPage(alone)
      await button(other, 'Let etter kameraet')
      await see(other, 'Fant ikke noe kamera')
      await shoot(other, 'kamera-leter', 'ikke-funnet')
    } finally {
      await Promise.all([browser.close(), alone.close()])
      camera.stop()
    }
  })
}
