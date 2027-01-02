import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test'

/** Where the pictures go. `docs/agents/verify/screens.sh` gives it. */
const FOLDER = resolve(process.env.SCREENS_FOLDER ?? 'test-results/screens')
/** The moment every picture is taken in, unless its state needs a later one. */
export const NOW = '2027-04-07T06:12:20+02:00'
/** `mobile` is an iPhone as the farmer has, and `desktop` a PC with a mouse. */
export const DEVICES = ['mobile', 'desktop'] as const
export type Device = (typeof DEVICES)[number]

/**
 * Every screen in the order of the menu, with its states. An `id` is the one the screen has on the master sketch. The state `full` is saved as `<id>.html`.
 * A link leads to the first screen with its route.
 */
const SCREENS: { id: string; title: string; route: string; states: string[] }[] = [
  { id: 'velkommen', title: 'Velkommen', route: '/inn', states: ['full', 'ny', 'invitert'] },
  { id: 'lenke-brukt', title: 'Lenka er brukt', route: '/inn', states: ['full'] },
  { id: 'bare-navn', title: 'Alt inne med gårdens kode', route: '/inn', states: ['full'] },
  { id: 'alt-med', title: 'Er du alt med?', route: '/inn', states: ['full', 'tall'] },
  { id: 'hjem', title: 'Hjem-skjermen', route: '/inn', states: ['full'] },
  { id: 'ute', title: 'Ikke med lenger', route: '/inn', states: ['full'] },
  { id: 'fjoset', title: 'Fjøset', route: '/', states: ['full', 'merket', 'ingen-kontakt', 'tom'] },
  { id: 'fjoset-blind', title: 'Ser ikke fjøset', route: '/', states: ['full'] },
  { id: 'natta', title: 'Natta', route: '/natta', states: ['full', 'tom'] },
  { id: 'bilder', title: 'Bilde for bilde', route: '/natta/$ten', states: ['full'] },
  { id: 'merkinger', title: 'Merkinger', route: '/merkinger', states: ['full', 'tom'] },
  { id: 'tall', title: 'Tall for 7 dager', route: '/tall', states: ['full', 'tom'] },
  { id: 'garden', title: 'Gården', route: '/garden', states: ['full'] },
  { id: 'kamera-status', title: 'Kameraet', route: '/kameraet', states: ['full', 'ingen-bilder', 'tom'] },
  { id: 'kamera-koble', title: 'Koble til kamera', route: '/kamera', states: ['full', 'tom'] },
  { id: 'kamera-pc', title: 'Bruk en PC', route: '/kamera/pc', states: ['full', 'steg-1', 'steg-2', 'steg-3', 'steg-4', 'steg-5'] },
  { id: 'kamera-leter', title: 'Finn kameraet', route: '/kamera på mottakeren', states: ['full', 'funnet', 'ikke-funnet'] },
  { id: 'kamera-passord', title: 'Passordet til kameraet', route: '/kamera på mottakeren', states: ['full'] },
  { id: 'kamera-ser', title: 'Bilde fra kameraet', route: '/kamera på mottakeren', states: ['full', 'logget-inn'] },
  { id: 'varsler', title: 'Varsler', route: '/varsler', states: ['full', 'paa', 'sperret'] },
  { id: 'folk', title: 'Hvem er med', route: '/folk', states: ['full', 'fjernet'] },
  { id: 'folk-inviter', title: 'Inviter noen', route: '/folk/inviter', states: ['full'] },
  { id: 'pc-ny', title: 'PC eller ny telefon', route: '/folk/pc', states: ['full'] },
  { id: 'slipp-inn', title: 'Slipp inn', route: '/slipp-inn', states: ['full'] },
  { id: 'eks', title: 'Se en natt', route: '/se-en-natt', states: ['full', 'steg-2', 'steg-3', 'steg-4', 'steg-5', 'steg-6', 'steg-7', 'steg-8'] },
  { id: 'fodselsuret', title: 'Fødselsuret: i gang', route: 'Fødselsuret /', states: ['full', 'tom'] },
  { id: 'fodselsuret-kode', title: 'Fødselsuret: gårdskoden', route: 'Fødselsuret /', states: ['full', 'feil'] },
  { id: 'fodselsuret-fodsel', title: 'Fødselsuret: én fødsel', route: 'Fødselsuret /fodsel/$id', states: ['full', 'ferdig'] },
  { id: 'fodselsuret-ferdige', title: 'Fødselsuret: ferdige', route: 'Fødselsuret /ferdige', states: ['full', 'tom'] },
]

/** The screen a link leads to, by its address as a pattern, in Lammevakt or in Fødselsuret. */
const leadsIn = (app: App) => SCREENS
  .filter(({ route }) => route.startsWith('Fødselsuret ') === (app === 'fodselsuret'))
  .map(({ id, route }): [address: string, id: string] => [`^${route.replace('Fødselsuret ', '').replace(/\$\w+/, '[^/]+')}$`, id])
type App = 'lammevakt' | 'fodselsuret'

function check(id: string, state: string) {
  if (!SCREENS.find((screen) => screen.id === id)?.states.includes(state)) throw new Error(`${id}.${state} is not in the list`)
}

/** Every file a whole run leaves, but the list itself. */
const files = () => SCREENS.flatMap(({ id, states }) => states.flatMap((state) => [...DEVICES.map((device) => `${id}.${state}.${device}.png`), pageOf(id, state)]))
const pageOf = (id: string, state: string) => (state === 'full' ? `${id}.html` : `${id}.${state}.html`)

/** Run first: takes away what an earlier run left, or a picture that is not taken now would look as if it was. Gives what is run last. */
export default function clear() {
  mkdirSync(FOLDER, { recursive: true })
  const list = join(FOLDER, 'screens.json')
  const before: { id: string }[] = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : [] // may have a screen that is gone since
  const ids = new Set([...SCREENS, ...before].map(({ id }) => id))
  for (const name of readdirSync(FOLDER)) {
    const id = /^([a-z0-9-]+)(\.[a-z0-9-]+\.(mobile|desktop)\.png|(\.[a-z0-9-]+)?\.html)$/.exec(name)?.[1]
    if (id && ids.has(id)) rmSync(join(FOLDER, name))
  }
  rmSync(list, { force: true })
  return finish
}

/** Run when all pictures are taken: writes the list, and fails when a screen lacks one. */
function finish() {
  const there = new Set(readdirSync(FOLDER))
  const missing = files().filter((name) => !there.has(name))
  if (missing.length) throw new Error(`Not taken: ${missing.join(', ')}`)
  writeFileSync(join(FOLDER, 'screens.json'), `${JSON.stringify(SCREENS.map(({ id, title, route }) => ({ id, title, route })), null, 2)}\n`)
}

/** A browser where these addresses lead to these ports on this machine, and no other leads anywhere. So no picture has a port in it, which is another one each time. */
export const browserWith = (ports: Record<string, number>) => chromium.launch({
  channel: 'chromium', // the headless shell always denies alerts
  env: { ...process.env, LANGUAGE: 'nb' } as Record<string, string>, // else a field for a time has AM and PM
  // What is drawn again alone, when only its words changed, gets another grain than the whole.
  args: ['--disable-partial-raster', '--no-proxy-server', `--host-resolver-rules=${[...Object.entries(ports).map(([address, port]) => `MAP ${address} 127.0.0.1:${port}`), 'MAP * 127.0.0.1:1'].join(',')}`],
})

/** Someone's phone or PC, which nobody knows yet. Its clock stands still at `NOW`. */
export async function open(browser: Browser, device: Device) {
  const context = await browser.newContext({
    ...(device === 'mobile' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent } : { viewport: { width: 1440, height: 900 } }),
    locale: 'nb-NO', timezoneId: 'Europe/Oslo', reducedMotion: 'reduce',
  })
  await context.clock.setFixedTime(new Date(NOW))
  return context
}

/** Put before an app's server: its clock says what is in `file`, and what it draws by lot is the same each time, so a QR code is too. */
export const stillServer = (file: string) => `
import { readFileSync } from 'node:fs'
import crypto from 'node:crypto'
import { syncBuiltinESMExports } from 'node:module'
const Real = Date, now = () => Real.parse(readFileSync(${JSON.stringify(file)}, 'utf8'))
globalThis.Date = class extends Real { constructor(...all) { all.length ? super(...all) : super(now()) } static now() { return now() } }
let drawn = 0
crypto.randomBytes = (size) => crypto.createHash('shake256', { outputLength: size }).update('made-up ' + drawn++).digest()
crypto.randomInt = (from, to) => from + crypto.randomBytes(4).readUInt32BE() % (to - from)
syncBuiltinESMExports()
`

/** `go`: what a button leads to, by its words: another screen's id, or a state of this one with a dot in front. */
type Options = { app?: App; go?: Record<string, string> }

/** Takes the picture of a screen as it stands, and on the phone saves the page too, as one file that asks for nothing. */
export async function shoot(page: Page, id: string, state = 'full', { app = 'lammevakt', go = {} }: Options = {}) {
  const device: Device = page.viewportSize()!.width === 390 ? 'mobile' : 'desktop'
  check(id, state)
  for (const to of Object.values(go)) {
    if (to[0] === '.') check(id, to.slice(1))
    else check(to, 'full')
  }
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  // Whole: nothing waits or moves, and it is the same twice in a row.
  let before = ''
  await expect.poll(async () => {
    const now = await page.evaluate(() => {
      const isMoving = document.getAnimations().some(({ playState, effect }) => playState === 'running' && Number(effect?.getComputedTiming().endTime) < 10_000)
      const waits = document.querySelector('[aria-busy=true], .lv-waits, .lv-row-waits, .lv-strip-waits, .lv-num-waits, .lv-bar')
      const isDrawn = [...document.images].every(({ complete, naturalWidth }) => complete && naturalWidth)
      return isMoving || waits || !isDrawn ? '' : document.documentElement.outerHTML
    })
    const isStill = !!now && now === before
    before = now
    return isStill
  }, { message: `${id}.${state} is whole`, intervals: [300], timeout: 20_000 }).toBe(true)
  await page.screenshot({ path: join(FOLDER, `${id}.${state}.${device}.png`), animations: 'disabled', fullPage: true })
  if (device === 'desktop') return
  const { html, lost } = await still(page, id, leadsIn(app), go)
  if (lost.length) throw new Error(`${id}.${state}: no button or no screen for ${lost.join(', ')}`)
  writeFileSync(join(FOLDER, pageOf(id, state)), html)
}

/** The page as it stands, in one file: styles and pictures inside, and no script. */
async function still(page: Page, id: string, leads: [string, string][], go: Record<string, string>) {
  // A picture from another machine, as the camera's own, can't be read in the page.
  const foreign: Record<string, string> = {}
  for (const image of await page.locator('img[src^="http"]:visible').all()) {
    const src = await image.evaluate((image: HTMLImageElement) => image.src)
    if (new URL(src).origin !== new URL(page.url()).origin) foreign[src] = `data:image/png;base64,${(await image.screenshot()).toString('base64')}`
  }
  return page.evaluate(makeStill, { id, leads, go, foreign })
}

/** Runs in the page. `lost`: the words in `go` that no button has, and the links that lead to no screen in the list. */
async function makeStill({ id, leads, go, foreign }: { id: string; leads: [string, string][]; go: Record<string, string>; foreign: Record<string, string> }) {
  const copy = document.documentElement.cloneNode(true) as HTMLElement
  const both = <K extends keyof HTMLElementTagNameMap>(name: K) => [...document.querySelectorAll(name)].map((real, i) => [real, copy.querySelectorAll(name)[i]] as const)
  for (const [real, image] of both('img')) {
    if (real.src.startsWith('data:image/png')) continue // the soft copy, which is a few pixels
    if (foreign[real.src]) {
      image.src = foreign[real.src]
      continue
    }
    // Twice as wide as it is shown, which a sharp screen can use.
    const width = Math.min(real.naturalWidth, 2 * (real.clientWidth || 390))
    const canvas = Object.assign(document.createElement('canvas'), { width, height: Math.round((width * real.naturalHeight) / real.naturalWidth) })
    canvas.getContext('2d')!.drawImage(real, 0, 0, canvas.width, canvas.height)
    image.src = canvas.toDataURL('image/webp', 0.8)
  }
  for (const [real, field] of both('input')) if (real.type !== 'password') field.setAttribute('value', real.value)
  const styles = await Promise.all([...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].map(async ({ href }) => (await fetch(href)).text()))
  for (const gone of copy.querySelectorAll('script, link, noscript')) gone.remove()
  copy.querySelector('head')!.append(Object.assign(document.createElement('style'), { textContent: styles.join('\n') }))
  const lost = new Set(Object.keys(go))
  const lead = (element: Element, to: string) => {
    if (to[0] !== '.') element.setAttribute('data-screen', to)
    else element.setAttribute('data-to-state', to === '.full' ? 'start' : to.slice(1)) // `start` is what the master sketch calls the page with no state in its name
  }
  for (const link of copy.querySelectorAll('a')) {
    const { pathname, search } = new URL(link.getAttribute('href') ?? '', location.href)
    const to = leads.find(([address]) => new RegExp(address).test(pathname))?.[1]
    const step = /steg=(\d)/.exec(search)?.[1]
    if (to) lead(link, step && to === id ? `.steg-${step}` : to)
    else lost.add(pathname)
    link.setAttribute('href', '#')
  }
  for (const button of copy.querySelectorAll('button')) {
    const words = [button.getAttribute('aria-label') ?? '', button.textContent!].find((words) => go[words])
    if (words) {
      lead(button, go[words])
      lost.delete(words)
    }
    button.type = 'button'
  }
  return { html: `<!doctype html>\n${copy.outerHTML}\n`, lost: [...lost] }
}

/** Every clock of this phone stands at `time` from now on. */
export const setTime = (context: BrowserContext, time: string) => context.clock.setFixedTime(new Date(time))
