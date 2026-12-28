import { devices, expect, type APIRequestContext, type Page } from '@playwright/test'
import { KEY, makeKeyPair, makePhone, test, type Barn } from './barn'
import { giveSubscription, inTime, turnOn } from './push'

test.use({ channel: 'chromium', userAgent: devices['Pixel 7'].userAgent })

// 02:34 in Norway, the same night as the app's server believes it is.
const FROM = '2027-04-07T00:34:12.000Z', TO = '2027-04-07T01:11:48.000Z'
const GAP = { camera: 'cam-1', from: FROM, to: null as string | null, minutes: 10 }
const AT_NIGHT = `const real = Date, shift = real.parse('2027-04-07T01:20:00Z') - real.now(); globalThis.Date = class extends real { constructor(...a) { a.length ? super(...a) : super(real.now() + shift) } static now() { return real.now() + shift } }`

/** Tells the app of a gap, as the receiver does. */
const tell = (request: APIRequestContext, barn: Barn, gap: object = GAP) =>
  request.post(`${barn.url}varsel`, { headers: { authorization: `Bearer ${KEY}` }, data: gap, maxRedirects: 0 })

/** Turns alerts on in the page, and gives a way to store more phones for the same person, by the same question. */
async function start(page: Page, barn: Barn) {
  const mine = await giveSubscription(page.context(), barn, '/mine')
  const saved = page.waitForRequest((sent) => sent.method() === 'POST' && !!sent.postData()?.includes(mine.keys.auth))
  await turnOn(page, barn)
  const sent = await saved, headers = await sent.allHeaders()
  const cookie = (await page.context().cookies()).map(({ name, value }) => `${name}=${value}`).join('; ')
  const alerts = (phone: { path: string; read: (body: Buffer) => any }) => () => barn.push.got.filter(({ path }) => path === phone.path).map(({ body }) => phone.read(body)).filter(({ tag }) => tag === 'gap')
  return {
    mine: { path: '/mine', got: () => mine.got().filter(({ tag }) => tag === 'gap') },
    async another(path: string) {
      const phone = makePhone()
      const body = sent.postData()!.replace(`${barn.push.url}/mine`, barn.push.url + path).replace(mine.keys.p256dh, phone.p256dh).replace(mine.keys.auth, phone.auth)
      const kept = Object.fromEntries(Object.entries(headers).filter(([name]) => !name.startsWith(':') && !['content-length', 'connection', 'host'].includes(name)))
      expect((await fetch(sent.url(), { method: 'POST', headers: { ...kept, cookie }, body })).status).toBe(200)
      return { path, auth: phone.auth, got: alerts({ path, read: phone.read }) }
    },
  }
}

test.describe('told by the receiver', () => {
  test.use({ preload: AT_NIGHT })

  test('each phone hears it once, and that the pictures are back once; one that fails is told again alone, and one that is gone is forgotten', async ({ page, barn, request }) => {
    const { mine, another } = await start(page, barn)
    const hers = await another('/hers'), gone = await another('/gone')
    const answers: Record<string, number> = { '/hers': 503, '/gone': 410 }
    barn.push.answer = (path) => answers[path] ?? 201
    const before = barn.push.got.length
    const asked = () => barn.push.got.slice(before).map(({ path }) => path).sort()
    const first = await tell(request, barn)
    expect([first.status(), await first.json()], 'hers has not heard').toEqual([503, { told: false }])
    expect(asked()).toEqual(['/gone', '/hers', '/mine'])
    delete answers['/hers']
    for (let i = 0; i < 2; i++) {
      const again = await tell(request, barn)
      expect([again.status(), await again.json()]).toEqual([200, { told: true }])
    }
    expect(asked(), 'nobody hears it twice').toEqual(['/gone', '/hers', '/hers', '/mine'])
    expect(mine.got()).toMatchObject([{ title: 'Ingen bilder siden 02:34', body: 'Grense 10 min uten bilder.', open: '/' }])
    expect(barn.push.got.at(-1)!.headers).toMatchObject({ urgency: 'high', ttl: '86400', topic: 'gap' })

    for (let i = 0; i < 2; i++) expect((await tell(request, barn, { ...GAP, to: TO })).status()).toBe(200)
    for (const phone of [mine, hers]) expect(phone.got().slice(-1)).toMatchObject([{ title: 'Bildene er tilbake', body: 'Borte i 37 min, 02:34–03:11.', open: '/' }])
    expect((await tell(request, barn, { ...GAP, from: TO })).status(), 'they stop again').toBe(200)
    expect(mine.got().map(({ title }) => title)).toEqual(['Ingen bilder siden 02:34', 'Bildene er tilbake', 'Ingen bilder siden 03:11'])
  })

  test('one push service that is silent, down or points elsewhere holds nobody up, and the receiver hears no yes', async ({ page, barn, request }) => {
    test.setTimeout(60_000)
    const { mine, another } = await start(page, barn)
    const slow = await another('/slow')
    for (const how of [undefined, 500, 429, 403, 307]) {
      barn.push.answer = (path) => (path === '/slow' ? how : 201)
      const started = Date.now()
      expect((await tell(request, barn)).status(), `${how ?? 'no answer'}`).toBe(503)
      expect(Date.now() - started, 'within the 15 seconds the receiver waits').toBeLessThan(9_000)
    }
    expect(mine.got(), 'once, though the app was asked five times').toHaveLength(1)
    for (const secret of ['/slow', slow.auth, KEY]) expect(barn.log().includes(secret), 'the log has a secret').toBe(false)
  })

  test('nonsense, and a camera the app does not show, alert nobody', async ({ page, barn, request }) => {
    const { mine } = await start(page, barn)
    expect((await tell(request, barn, {})).status()).toBe(400)
    const other = await tell(request, barn, { ...GAP, camera: 'cam-2' })
    expect([other.status(), await other.json()], 'the receiver reads this').toEqual([404, { error: 'unknown camera' }])
    expect(mine.got()).toHaveLength(0)
  })
})

for (const [what, settings] of [
  ['without a key pair', { keyPair: { public: '', private: '' } }],
  ['with two keys that do not belong together', { keyPair: { public: makeKeyPair().public, private: makeKeyPair().private } }],
  ['without a database', { databaseUrl: 'postgres://bruker:hemmelig@127.0.0.1:9/varsler' }],
] as const) {
  test.describe(what, () => {
    test.use(settings)
    test('the receiver hears no yes, and asks again', async ({ barn, request }) => {
      expect((await tell(request, barn)).status()).toBe(503)
      expect((await tell(request, barn, {})).status(), 'the installer’s check of the key alerts nobody').toBe(400)
    })
  })
}

test.describe('with a receiver that watches', () => {
  test.use({ watches: true })
  test('a phone that can not be reached is told when it can, and «Fjøset» says which', async ({ page, barn }) => {
    test.setTimeout(60_000)
    await page.goto(barn.url)
    await barn.upload(page, '#555')
    const { mine } = await start(page, barn)
    const before = barn.push.got.length
    barn.push.answer = () => 503
    barn.age(11 * 60)
    await expect.poll(() => barn.push.got.length - before, inTime).toBeGreaterThan(2)
    await page.goto(barn.url)
    await expect(page.getByText('Ingen varsel ennå')).toBeVisible(inTime)
    barn.push.answer = () => 201
    await expect.poll(() => barn.log().includes('answered 503')).toBe(true)
    const tries = mine.got().length
    await expect.poll(() => mine.got().length, inTime).toBeGreaterThan(tries)
    await page.waitForTimeout(2_500)
    expect(mine.got().length - tries, 'and then no more').toBeLessThanOrEqual(1)
  })
})
