import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createDecipheriv, createECDH, createHash, hkdfSync, randomBytes, scryptSync } from 'node:crypto'
import { once } from 'node:events'
import { linkSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer, type IncomingHttpHeaders } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'

export const KEY = 'made-up-key'
export const CODE = 'lam-eksempel'
/** What a phone from the time of the farm's code has. */
export const FARM_COOKIE = 'fjosopptakeren'
export const farmLogin = (code = CODE) => scryptSync(code, `${FARM_COOKIE} ${KEY}`, 32).toString('hex')
/** The key a phone sends with its tap on «Bli med». */
export const makeKey = () => randomBytes(32).toString('base64url')

/** A key pair for web push, made up on each run. */
export function makeKeyPair() {
  const pair = createECDH('prime256v1')
  const publicKey = pair.generateKeys('base64url')
  const short = pair.getPrivateKey() // without the zeros in front
  return { public: publicKey, private: Buffer.concat([Buffer.alloc(32 - short.length), short]).toString('base64url') }
}

/** Runs the receiver with the clock a test has set, or the machine's own until then. */
const RECEIVER = `
import sys, http.server, receiver.progress, receiver.store, receiver.tries
from pathlib import Path
class Clock(receiver.store.datetime):
    @classmethod
    def now(cls, tz=None):
        said = Path(sys.argv[1] + ".clock")
        return cls.fromisoformat(said.read_text()) if said.exists() else super().now(tz)
receiver.progress.datetime = receiver.store.datetime = receiver.tries.datetime = Clock
said_at = http.server.BaseHTTPRequestHandler.date_time_string
http.server.BaseHTTPRequestHandler.date_time_string = lambda self, at=None: said_at(self, at or Clock.now().timestamp())
from receiver.__main__ import main
main()`

/** Put before the receiver: then it looks for silence at once and often, and tries again after a second. */
const HURRIED = `
import receiver.watch
receiver.watch.START, receiver.watch.LOOK, receiver.watch.OFTEN = 0, 0.3, 1
`

/** The keys a stand-in phone subscribes with, and what reads an alert that was made for them (RFC 8291). */
export function makePhone() {
  const mine = createECDH('prime256v1'), p256dh = mine.generateKeys(), auth = randomBytes(16)
  const read = (body: Buffer) => {
    const salt = body.subarray(0, 16), theirs = body.subarray(21, 21 + body[20]), locked = body.subarray(21 + body[20])
    const derive = (key: Buffer, salt: Buffer, info: string | Buffer, length: number) => Buffer.from(hkdfSync('sha256', key, salt, info, length))
    const secret = derive(mine.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), p256dh, theirs]), 32)
    const opener = createDecipheriv('aes-128-gcm', derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16), derive(secret, salt, 'Content-Encoding: nonce\0', 12))
    opener.setAuthTag(locked.subarray(-16))
    const text = Buffer.concat([opener.update(locked.subarray(0, -16)), opener.final()]).toString()
    return JSON.parse(text.slice(0, text.lastIndexOf('\x02')))
  }
  return { p256dh: p256dh.toString('base64url'), auth: auth.toString('base64url'), read }
}

/** Run before the app: then its database in memory is in this folder instead, and is there after an update. */
const keepIn = (folder: string) => `
import { registerHooks } from 'node:module'
const kept = 'data:text/javascript,' + encodeURIComponent('import { PGlite as Real } from ${JSON.stringify(pathToFileURL(resolve('node_modules/@electric-sql/pglite/dist/index.js')).href)}; export class PGlite extends Real { constructor() { super(${JSON.stringify(folder)}) } }')
registerHooks({ resolve: (name, context, next) => (name === '@electric-sql/pglite' ? { url: kept, shortCircuit: true } : next(name, context)) })`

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
  /** The stand-in for the phones' push services. */
  push: {
    url: string
    /** What it has been given, in order. `path` says for which phone. */
    got: { path: string; headers: IncomingHttpHeaders; body: Buffer }[]
    /** The status it answers for a phone from now on, or nothing to give no answer. */
    answer: (path: string) => number | undefined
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
  /** The link the owner's command on the receiver's machine gives. */
  invite: () => Promise<string>
  /** Lets a phone in as a new person, with an invitation of its own. */
  join: (phone: APIRequestContext, name: string) => Promise<void>
  /** Stop what is from before (`before`), and start today's on the same disk, or with the same database. */
  updateReceiver: () => Promise<void>
  updateApp: (between?: (database: string) => Promise<void>) => Promise<void>
  /** Starts the app again with this code in its settings, at the same address. The database is new too. */
  changeCode: (code: string) => Promise<void>
}

/** Runs the real receiver and the built app. The phone is in as Ola, unless `letIn` is false. */
export const test = base.extend<{ barn: Barn; letIn: boolean; before: { folder?: string; app?: boolean; receiver?: boolean; keepsDatabase?: boolean }; watches: boolean; minutes?: number; farmCode: string; appKey: string; databaseUrl: string; preload: string; keyPair: { public: string; private: string }; claudeSettings: Record<string, string> }>({
  letIn: [true, { option: true }],
  /** The folder with an earlier version of this POC, and what is started from it. With a folder, or `keepsDatabase`, the database outlives the app, and `between` can open it. */
  before: [{}, { option: true }],
  /** The receiver looks for silence, and has the app's address. */
  watches: [false, { option: true }],
  /** How long it waits before it alerts, when that is not the 10 minutes it waits by itself. */
  minutes: [undefined, { option: true }],
  farmCode: [` ${CODE}\n`, { option: true }],
  /** The receiver's key as the app has it. */
  appKey: [KEY, { option: true }],
  databaseUrl: ['memory', { option: true }],
  /** JavaScript the app's server runs before the app. */
  preload: ['', { option: true }],
  keyPair: [makeKeyPair(), { option: true }],
  /** The two settings that let Claude see the barn. Empty, also when the machine that runs the tests has them. */
  claudeSettings: [{}, { option: true }],
  barn: async ({ request, context, letIn, before, watches, minutes, farmCode, appKey, databaseUrl, preload, keyPair, claudeSettings }, use) => {
    const [app, http, ftp, api, pushes] = await freePorts(5)
    const folder = mkdtempSync(join(tmpdir(), 'barn-'))
    const settings = join(folder, 'settings.toml')
    writeFileSync(settings, `key = "${KEY}"\ndata = "${folder}/data"\n[http]\nport = ${http}\n[ftp]\nport = ${ftp}\npassive_address = "203.0.113.5"\n${watches ? `[alerts]\napp = "http://127.0.0.1:${app}"\n${minutes ? `minutes = ${minutes}\n` : ''}` : ''}[cameras]\ncam-1 = "made-up"\n`)
    const claude: Barn['claude'] = { asked: [], answer: () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } }) }
    const standIn = createHttpServer(async (question, reply) => {
      let body = ''
      for await (const part of question) body += part
      claude.asked.push({ path: question.url!, headers: question.headers, body: JSON.parse(body) })
      const { status = 200, body: says } = await claude.answer()
      reply.writeHead(status, { 'content-type': 'application/json' }).end(typeof says === 'string' ? says : JSON.stringify(says))
    }).listen(api, '127.0.0.1')
    await once(standIn, 'listening')
    const push: Barn['push'] = { url: `http://127.0.0.1:${pushes}`, got: [], answer: () => 201 }
    const pushService = createHttpServer(async (question, reply) => {
      const parts: Buffer[] = []
      for await (const part of question) parts.push(part)
      push.got.push({ path: question.url!, headers: question.headers, body: Buffer.concat(parts) })
      const status = push.answer(question.url!)
      if (status) reply.writeHead(status).end()
    }).listen(pushes, '127.0.0.1')
    await once(pushService, 'listening')
    const receiverUrl = `http://127.0.0.1:${http}`
    const env: NodeJS.ProcessEnv = {
      ...process.env, ANTHROPIC_API_KEY: '', CLAUDE_SEES_BARN: '', ...claudeSettings, CLAUDE_STAND_IN: `http://127.0.0.1:${api}`, PUSH_STAND_IN: push.url,
      RECEIVER_URL: receiverUrl, RECEIVER_KEY: appKey, FARM_CODE: farmCode, DATABASE_URL: databaseUrl, VAPID_PUBLIC_KEY: keyPair.public, VAPID_PRIVATE_KEY: keyPair.private, HOST: '127.0.0.1', PORT: String(app),
    }
    const first = preload + (before.folder || before.keepsDatabase ? keepIn(join(folder, 'database')) : '')
    if (first) env.NODE_OPTIONS = `--import data:text/javascript,${encodeURIComponent(first)}`
    // Its own process group, since uv starts the receiver as a child.
    const startReceiver = (isOld: boolean) => spawn('uv', ['run', '--frozen', 'python', '-c', (watches && !isOld ? HURRIED : '') + RECEIVER, settings], { cwd: isOld ? join(before.folder!, 'receiver') : 'receiver', detached: true, stdio: 'ignore' })
    let receiver = startReceiver(!!before.receiver)
    let log = ''
    const startApp = (isOld: boolean) => {
      const started = spawn(process.execPath, ['.output/server/index.mjs'], { env, cwd: isOld ? before.folder : undefined })
      for (const out of [started.stdout, started.stderr]) out.on('data', (text) => (log += text))
      return started
    }
    let server = startApp(!!before.app)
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
      const invite = async () => (await (await request.post(`${url}invitasjon`, { headers: { authorization: `Bearer ${KEY}` } })).json()).link as string
      const letInAs = async (phone: APIRequestContext, name: string) => {
        const answer = await phone.post(`${url}inn/bli-med`, { headers: { origin: new URL(url).origin }, data: { name, invitation: (await invite()).split('#')[1], key: makeKey() } })
        expect([answer.status(), await answer.json()]).toEqual([200, { state: 'in' }])
      }
      if (letIn && databaseUrl === 'memory') await letInAs(context.request, 'Ola')
      else if (letIn) { // a database that is broken, or a stand-in: the receiver's list alone lets the phone in
        const token = makeKey()
        const accesses = { [createHash('sha256').update(token).digest('hex')]: 1 }
        await request.put(`${receiverUrl}/access`, { headers: { authorization: `Bearer ${KEY}` }, data: { number: 1, accesses } })
        await context.addCookies([{ name: 'lammevakt', value: token, url, httpOnly: true, sameSite: 'Lax' }])
      }
      await use({
        invite,
        join: letInAs,
        url,
        receiver: receiverUrl,
        claude,
        push,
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
        async updateReceiver() {
          process.kill(-receiver.pid!, 'SIGKILL')
          await once(receiver, 'exit')
          receiver = startReceiver(false)
          await shut(receiverUrl)
        },
        async updateApp(between) {
          server.kill('SIGKILL')
          await once(server, 'exit')
          await between?.(join(folder, 'database'))
          server = startApp(false)
          await shut(url)
        },
        async changeCode(code) {
          server.kill('SIGKILL') // on SIGTERM the database in memory keeps the process running for a while
          await once(server, 'exit')
          env.FARM_CODE = code
          server = startApp(false)
          await shut(url)
        },
      })
    } finally {
      server.kill('SIGKILL')
      standIn.close()
      standIn.closeAllConnections()
      pushService.close()
      pushService.closeAllConnections()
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
  const base64 = await page.getByRole('img', { name: /bilde fra fjøset/i }).evaluate(async (img: HTMLImageElement) => {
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

/**
 * Each piece of text on the screen has 4.5:1 to what really lies behind it, also a picture, which axe can't measure. Large text needs 3:1.
 * The page is drawn once more without its text and icons, and the hardest hundredth of the points behind each line decides.
 * `asDrawn`: more style for that drawing, to hold still what moves.
 */
export async function expectReadable(page: Page, when: string, asDrawn = '') {
  // What is on its way in is half there: its text is measured when it stands. The slow lights go on.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(({ playState, effect }) => playState === 'running' && Number(effect?.getComputedTiming().endTime) < 2_000).length), 'what comes in has come').toBe(0)
  const texts = await page.evaluate(() => {
    const found: { text: string; colour: string; needs: number; x: number; y: number; width: number; height: number }[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const { parentElement: owner } = node, text = node.nodeValue!.trim()
      if (!text || !owner?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || owner.closest('.heard, script, style, [aria-disabled=true]')) continue
      const { color, fontSize, fontWeight } = getComputedStyle(owner), size = parseFloat(fontSize)
      let opacity = 1
      for (let up: Element | null = owner; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity)
      const list = owner.closest('.lv-main-part'), fadesFrom = list && getComputedStyle(list).maskImage !== 'none' ? list.getBoundingClientRect().bottom - 16 : Infinity
      const range = document.createRange()
      range.selectNode(node)
      for (const { x, y, width, height } of range.getClientRects()) {
        const seen = document.elementFromPoint(x + width / 2, y + height / 2)
        if (width < 2 || height < 2 || y + height > fadesFrom || !seen || !(seen === owner || owner.contains(seen) || seen.contains(owner))) continue // off the screen, on its way out of the list, or under something
        found.push({ text, colour: `${color} ${opacity}`, needs: size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700) ? 3 : 4.5, x, y, width, height })
      }
    }
    return found
  })
  expect(texts.length, when).toBeGreaterThan(0)
  const style = await page.addStyleTag({ content: '* { color: transparent !important; -webkit-text-fill-color: transparent !important; transition: none !important } .lv-page svg { visibility: hidden !important }' + asDrawn })
  const drawn = (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64')
  await style.evaluate((element: Element) => element.remove())
  const poor = await page.evaluate(async ({ texts, drawn }) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${drawn}`)).blob())
    const pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!
    pen.drawImage(image, 0, 0)
    const light = (r: number, g: number, b: number) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * x + 0.7152 * y + 0.0722 * z
    }
    return texts.flatMap(({ text, colour, needs, x, y, width, height }) => {
      const [r, g, b, ...seen] = [...colour.matchAll(/[\d.]+/g)].map(Number) // `seen`: its own alpha, when it has one, and the opacity of what it stands in
      const see = seen.reduce((all, one) => all * one)
      const { data } = pen.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, width), Math.max(1, height))
      const ratios: number[] = []
      for (let i = 0; i < data.length; i += 4) {
        const [R, G, B] = [data[i], data[i + 1], data[i + 2]]
        const [one, two] = [light(r * see + R * (1 - see), g * see + G * (1 - see), b * see + B * (1 - see)), light(R, G, B)]
        ratios.push((Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05))
      }
      const worst = ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 100)]
      return worst < needs ? [`${text}: ${worst.toFixed(2)}`] : []
    })
  }, { texts, drawn })
  expect(poor, `contrast ${when}`).toEqual([])
}

/** Holds on every state of the page. 195 px is a 390 px phone with everything at 200 %, and 844 × 390 one on its side. It ends upright at 390 px. */
export async function expectGoodPage(page: Page) {
  for (const [width, height] of [[1440, 844], [844, 390], [195, 844], [320, 844], [390, 844]]) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `no sideways scrolling at ${width} px`).toBeLessThanOrEqual(width)
    // What the page cuts off at its edge does not scroll, but it can't be read either.
    expect(await page.evaluate(() => [...document.querySelectorAll('.lv-head, .lv-main-part, .lv-foot, .lv-tabs, .lv-glass, .lv-slip')].filter((part) => part.scrollWidth > part.clientWidth + 1).map((part) => part.className)), `nothing is wider than its place at ${width} px`).toEqual([])
    await expectAccessible(page, `at ${width} px`)
  }
}
