import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createECDH, createHash, randomBytes, scryptSync } from 'node:crypto'
import { once } from 'node:events'
import { linkSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer, type IncomingHttpHeaders } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'

export const KEY = 'made-up-key'
export const CODE = 'lam-eksempel'

/** What a phone got from the app before people had names, for the farm's code. */
export const farmLogin = (code = CODE, key = KEY) => scryptSync(code, `fjosopptakeren ${key}`, 32).toString('hex')

/** A link that lets one person in, from the owner's command on the receiver's machine. */
export async function ownersLink(request: APIRequestContext, url: string, key = KEY) {
  const made = await request.post(`${url}invitasjon`, { headers: { authorization: `Bearer ${key}` } })
  expect(made.status()).toBe(200)
  return (await made.json()).link as string
}

/** One of the invitation page's own questions, as that page sends it. */
export const askDoor = (request: APIRequestContext, url: string, what: string, data: object, headers: Record<string, string> = {}) =>
  request.post(`${url}inn/${what}`, { data, headers: { origin: new URL(url).origin, ...headers }, maxRedirects: 0 })

/** Lets the browser that `request` belongs to in as this person, by a new link. Gives the cookie to send by hand: a request without a page never sends a secure one over http. */
export async function joinAs(request: APIRequestContext, url: string, name: string, key = KEY) {
  const token = (await ownersLink(request, url, key)).split('#')[1]
  const joined = await askDoor(request, url, 'bli-med', { token, name, tap: randomBytes(32).toString('base64url') })
  expect(await joined.json()).toEqual({ state: 'in' })
  return { cookie: joined.headers()['set-cookie'].split(';')[0] }
}

/** A key pair for web push, made up on each run. */
export function makeKeyPair() {
  const pair = createECDH('prime256v1')
  const publicKey = pair.generateKeys('base64url')
  const short = pair.getPrivateKey() // without the zeros in front
  return { public: publicKey, private: Buffer.concat([Buffer.alloc(32 - short.length), short]).toString('base64url') }
}

/** Runs the receiver with the clock a test has set, or the machine's own until then. */
const RECEIVER = `
import sys, http.server, receiver.progress, receiver.store, receiver.tries, receiver.watch
from pathlib import Path
class Clock(receiver.store.datetime):
    @classmethod
    def now(cls, tz=None):
        said = Path(sys.argv[1] + ".clock")
        return cls.fromisoformat(said.read_text()) if said.exists() else super().now(tz)
receiver.progress.datetime = receiver.store.datetime = receiver.tries.datetime = receiver.watch.datetime = Clock
receiver.watch.FIRST_LOOK = receiver.watch.LOOK_EVERY = receiver.watch.ASK_AGAIN = 0.5 # seconds
said_at = http.server.BaseHTTPRequestHandler.date_time_string
http.server.BaseHTTPRequestHandler.date_time_string = lambda self, at=None: said_at(self, at or Clock.now().timestamp())
from receiver.__main__ import main
main()`

export type Barn = {
  url: string
  /** The receiver's own address. */
  receiver: string
  /** The stand-in for Claude's API. */
  claude: {
    /** What the app has asked it, in order. */
    asked: { path: string; headers: IncomingHttpHeaders; body: any }[]
    /** How it answers from now on: at first as if it is down. */
    answer: () => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>
  }
  /** What the app has written to its output. */
  log: () => string
  /** When the receiver says the newest picture came. */
  receivedAt: () => Promise<Date>
  /** A generated JPEG, 1280 px wide. */
  draw: (page: Page, colour: string, height?: number) => Promise<Buffer>
  /** Uploads a generated 4:3 picture as the camera does, and gives its bytes. */
  upload: (page: Page, colour: string) => Promise<Buffer>
  /**
   * Stores the same picture as received at each of these times, in this order, without the camera's 60 a minute.
   * Oldest first, as a camera sends them: the receiver's read of the day stops at the first one before it.
   */
  fill: (picture: Buffer, times: number[]) => void
  /** Uploads bytes with the parts of a JPEG as the camera does, this many kB, at this time by the receiver's clock. */
  uploadAt: (time: string, kB: number) => void
  /** Logs in as the camera, and sends nothing. A wrong password is answered after 3 seconds. */
  logIn: (password?: string) => void
  /** Uploads these bytes as the camera does, also when the receiver refuses them. */
  send: (file: Buffer) => void
  /** Makes the receiver's disk fail for one upload. */
  sendToFullDisk: (file: Buffer) => void
  /** Stops the receiver's clock at this time, for its answers, the logins, the pictures, «Natta», the numbers and the count of codes. */
  setClock: (time: string) => void
  /** Makes the newest picture this many seconds old by the receiver's clock. */
  age: (seconds: number) => void
  /** Stops and wakes the receiver's process. Stopped, it takes the call and says nothing. */
  silence: () => void
  wake: () => void
  /** Starts the app again with this code in its settings, at the same address. A database in its memory is then empty. */
  changeCode: (code: string) => Promise<void>
}

/** Runs the real receiver and the built app. The phone is in as «Ola», or with `farm` by the farm's old code and without a name, unless `letIn` is false. */
export const test = base.extend<{ barn: Barn; letIn: boolean | 'farm'; alerts: boolean; farmCode: string; appKey: string; databaseUrl: string; preload: string; keyPair: { public: string; private: string }; claudeSettings: Record<string, string> }>({
  letIn: [true, { option: true }],
  farmCode: [` ${CODE}\n`, { option: true }],
  /** The receiver has the app's address, and asks for alerts after 10 minutes without pictures. */
  alerts: [false, { option: true }],
  /** The receiver's key as the app has it. */
  appKey: [KEY, { option: true }],
  databaseUrl: ['memory', { option: true }],
  /** JavaScript the app's server runs before the app. */
  preload: ['', { option: true }],
  keyPair: [makeKeyPair(), { option: true }],
  /** The two settings that let Claude see the barn. Empty, also when the machine that runs the tests has them. */
  claudeSettings: [{}, { option: true }],
  barn: async ({ request, context, letIn, alerts, farmCode, appKey, databaseUrl, preload, keyPair, claudeSettings }, use) => {
    const [app, http, ftp, api] = await freePorts(4)
    const folder = mkdtempSync(join(tmpdir(), 'barn-'))
    const settings = join(folder, 'settings.toml')
    writeFileSync(settings, `key = "${KEY}"\ndata = "${folder}/data"\n[http]\nport = ${http}\n[ftp]\nport = ${ftp}\npassive_address = "203.0.113.5"\n[cameras]\ncam-1 = "made-up"\n${alerts ? `[alerts]\napp = "http://127.0.0.1:${app}"\n` : ''}`)
    const claude: Barn['claude'] = { asked: [], answer: () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } }) }
    const standIn = createHttpServer(async (question, reply) => {
      let body = ''
      for await (const part of question) body += part
      claude.asked.push({ path: question.url!, headers: question.headers, body: JSON.parse(body) })
      const { status = 200, body: says } = await claude.answer()
      reply.writeHead(status, { 'content-type': 'application/json' }).end(typeof says === 'string' ? says : JSON.stringify(says))
    }).listen(api, '127.0.0.1')
    await once(standIn, 'listening')
    const receiverUrl = `http://127.0.0.1:${http}`
    const env: NodeJS.ProcessEnv = {
      ...process.env, ANTHROPIC_API_KEY: '', CLAUDE_SEES_BARN: '', ...claudeSettings, CLAUDE_STAND_IN: `http://127.0.0.1:${api}`,
      RECEIVER_URL: receiverUrl, RECEIVER_KEY: appKey, FARM_CODE: farmCode, DATABASE_URL: databaseUrl, VAPID_PUBLIC_KEY: keyPair.public, VAPID_PRIVATE_KEY: keyPair.private, HOST: '127.0.0.1', PORT: String(app),
    }
    if (preload) env.NODE_OPTIONS = `--import data:text/javascript,${encodeURIComponent(preload)}`
    // Its own process group, since uv starts the receiver as a child.
    const receiver = spawn('uv', ['run', '--frozen', 'python', '-c', RECEIVER, settings], { cwd: 'receiver', detached: true, stdio: 'ignore' })
    let log = ''
    const startApp = () => {
      const started = spawn(process.execPath, ['.output/server/index.mjs'], { env })
      for (const out of [started.stdout, started.stderr]) out.on('data', (text) => (log += text))
      return started
    }
    let server = startApp()
    const asCamera = (password: string) => ['-sS', '--user', `cam-1:${password}`, `ftp://127.0.0.1:${ftp}/snap.jpg`]
    const send = (picture: Buffer) => execFileSync('curl', [...asCamera('made-up'), '-T', '-'], { input: picture })
    const sendAny = (file: Buffer) => void spawnSync('curl', [...asCamera('made-up'), '-T', '-'], { input: file })
    /** Waits while the receiver reads, for the page may be asking it. */
    const openIndex = () => {
      const db = new DatabaseSync(join(folder, 'data/pictures.db'))
      db.exec('PRAGMA busy_timeout = 5000')
      return db
    }
    let stoppedAt: number | undefined
    const setClock = (time: string) => {
      stoppedAt = Date.parse(time)
      writeFileSync(`${settings}.clock`, new Date(time).toISOString().replace('Z', '+00:00'))
    }
    const url = `http://127.0.0.1:${app}/`
    const shut = (address: string) =>
      expect.poll(() => request.get(address).then((answer) => answer.status(), () => 0), { message: address, timeout: 20_000 }).toBe(401)
    try {
      await shut(receiverUrl)
      await shut(url)
      expect([receiver.exitCode, server.exitCode], 'both are ours, not another run’s').toEqual([null, null])
      const domain = { domain: '127.0.0.1', path: '/' }
      if (letIn === 'farm') await context.addCookies([{ name: 'fjosopptakeren', value: farmLogin(CODE, appKey), ...domain }])
      else if (letIn && databaseUrl === 'memory') await joinAs(context.request, url, 'Ola', appKey)
      else if (letIn) { // without a database that works the receiver's list lets the phone in
        const token = randomBytes(32).toString('base64url')
        const list = { number: Date.now(), hashes: [createHash('sha256').update(token).digest('hex')] }
        expect((await request.put(`${receiverUrl}/access`, { data: list, headers: { authorization: `Bearer ${KEY}` } })).status()).toBe(200)
        await context.addCookies([{ name: 'lammevakt', value: token, ...domain }])
      }
      await use({
        url,
        receiver: receiverUrl,
        claude,
        log: () => log,
        async receivedAt() {
          const answer = await request.get(`${receiverUrl}/cameras/cam-1/newest`, { headers: { authorization: `Bearer ${KEY}` } })
          return new Date((await answer.json()).picture.receivedAt)
        },
        async draw(page, colour, height = 960) {
          const drawn = await page.evaluate(([fill, height]) => {
            const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height })
            const pen = canvas.getContext('2d')!
            pen.fillStyle = fill
            pen.fillRect(0, 0, 1280, height)
            pen.fillStyle = '#fff'
            pen.font = '48px sans-serif'
            pen.fillText('Generert testbilde, ikke et ekte fjøs', 40, height - 40)
            return canvas.toDataURL('image/jpeg').split(',')[1]
          }, [colour, height] as const)
          return Buffer.from(drawn, 'base64')
        },
        async upload(page, colour) {
          const picture = await this.draw(page, colour)
          send(picture)
          return picture
        },
        fill(picture, times) {
          const db = openIndex()
          const add = db.prepare("INSERT INTO pictures (camera, id, received_at, camera_file_name) VALUES ('cam-1', ?, ?, '')")
          const drawn = join(folder, `${randomBytes(16).toString('hex')}.jpg`)
          writeFileSync(drawn, picture)
          db.exec('BEGIN')
          for (const at of times) {
            const id = randomBytes(16).toString('hex')
            linkSync(drawn, join(folder, `data/pictures/cam-1/${id}.jpg`)) // a day of copies would be 400 MB
            add.run(id, new Date(at).toISOString())
          }
          db.exec('COMMIT')
          db.close()
        },
        uploadAt(time, kB) {
          setClock(time)
          send(Buffer.concat([Buffer.from('ffd8ffda0002', 'hex'), Buffer.alloc(kB * 1000 - 8), Buffer.from('ffd9', 'hex')]))
        },
        logIn: (password = 'made-up') => void spawnSync('curl', [...asCamera(password), '-Q', 'PWD']),
        send: sendAny,
        sendToFullDisk(file) {
          const disk = join(folder, 'data/pictures/cam-1')
          renameSync(disk, `${disk}-away`)
          sendAny(file)
          renameSync(`${disk}-away`, disk)
        },
        setClock,
        age(seconds) {
          const db = openIndex()
          db.prepare('UPDATE pictures SET received_at = ? WHERE number = (SELECT max(number) FROM pictures)').run(new Date((stoppedAt ?? Date.now()) - seconds * 1000).toISOString())
          db.close()
        },
        silence: () => process.kill(-receiver.pid!, 'SIGSTOP'),
        wake: () => process.kill(-receiver.pid!, 'SIGCONT'),
        async changeCode(code) {
          server.kill('SIGKILL') // on SIGTERM the database in memory keeps the process running for a while
          await once(server, 'exit')
          env.FARM_CODE = code
          server = startApp()
          await shut(url)
        },
      })
    } finally {
      server.kill('SIGKILL')
      standIn.close()
      standIn.closeAllConnections()
      if (receiver.exitCode === null) process.kill(-receiver.pid!, 'SIGKILL')
      rmSync(folder, { recursive: true, force: true })
    }
  },
})

/** A message as the API gives it, with this answer: https://platform.claude.com/docs/en/api/messages */
export const recorded = (answer: unknown, stop_reason = 'end_turn') => ({
  id: 'msg_recorded', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason, stop_sequence: null,
  content: [{ type: 'thinking', thinking: '', signature: 'made-up' }, { type: 'text', text: typeof answer === 'string' ? answer : JSON.stringify(answer) }],
  usage: { input_tokens: 2100, output_tokens: 90 },
})

/** Ports nobody uses, so two checkouts can run the tests at once. Held together until all are known, so they differ. */
async function freePorts(count: number) {
  const held = Array.from({ length: count }, () => createServer().listen(0, '127.0.0.1'))
  await Promise.all(held.map((server) => once(server, 'listening')))
  const ports = held.map((server) => (server.address() as AddressInfo).port)
  await Promise.all(held.map((server) => once(server.close(), 'close')))
  return ports
}

/** The paths the page asks for from now on that start with this, in order. */
export function asksFor(page: Page, start: string) {
  const paths: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith(start)) paths.push(pathname)
  })
  return paths
}

/** The pictures that have come over the line from now on, in order, without the ones the browser still had. Not with page.route: it turns the browser's cache off. */
export async function downloadsOf(page: Page) {
  const paths: string[] = []
  const network = await page.context().newCDPSession(page)
  const asked = new Map<string, string>()
  network.on('Network.requestWillBeSent', ({ requestId, request }) => asked.set(requestId, new URL(request.url).pathname))
  network.on('Network.requestServedFromCache', ({ requestId }) => asked.delete(requestId))
  network.on('Network.loadingFinished', ({ requestId }) => {
    const path = asked.get(requestId)
    if (path?.startsWith('/bilde/')) paths.push(path)
  })
  await network.send('Network.enable')
  return paths
}

/** The browser lets go of all it may, as a phone does after a while or when it needs the memory. */
export async function forget(page: Page) {
  const heap = await page.context().newCDPSession(page)
  await heap.send('HeapProfiler.collectGarbage')
  await heap.detach()
}

/** Counts among the elements of this kind that the page holds, on the screen or not. `count` is a function of them all, as text. The browser lets go of all it may first. */
export async function inMemory(page: Page, kind: 'HTMLElement' | 'HTMLImageElement', count: string) {
  const heap = await page.context().newCDPSession(page)
  const { result: elements } = await heap.send('Runtime.evaluate', { expression: `${kind}.prototype` })
  const { objects } = await heap.send('Runtime.queryObjects', { prototypeObjectId: elements.objectId! })
  const { result, exceptionDetails } = await heap.send('Runtime.callFunctionOn', { objectId: objects.objectId!, functionDeclaration: `function () { return (${count})(this) }`, returnByValue: true })
  await heap.detach()
  expect(exceptionDetails).toBeUndefined()
  return result.value as number
}

/** How many different pictures from `/bilde/` the page holds an `<img>` with. */
export const picturesInMemory = (page: Page) => inMemory(page, 'HTMLImageElement', "(all) => new Set(all.map((img) => img.src).filter((src) => src.includes('/bilde/'))).size")

/** The bytes of the picture on the screen. */
export async function shownBytes(page: Page) {
  const base64 = await page.getByRole('img').evaluate(async (img: HTMLImageElement) => {
    const bytes = new Uint8Array(await (await fetch(img.currentSrc)).arrayBuffer())
    return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  })
  return Buffer.from(base64, 'base64')
}

/** The phone sleeps, long enough for a question asked by mistake to be sent, and is taken up again. */
export const takeUp = (page: Page) => page.evaluate(async () => {
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    if (hidden) await new Promise((slept) => setTimeout(slept, 200))
  }
})

/** axe finds nothing serious or critical, as the page stands. */
export async function expectAccessible(page: Page, when: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical'), `axe ${when}`).toEqual([])
}

/** Holds on every state of the page. 195 px is a 390 px phone with everything at 200 %. */
export async function expectGoodPage(page: Page) {
  for (const width of [1440, 195, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `no sideways scrolling at ${width} px`).toBeLessThanOrEqual(width)
    await expectAccessible(page, `at ${width} px`)
  }
}
