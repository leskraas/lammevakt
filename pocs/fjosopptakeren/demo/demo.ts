import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { createServer as createSocket, type AddressInfo } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { startCamera } from '../e2e/camera.ts'
import { makeKeyPair, makePhone } from './phone.ts'

// `pnpm demo`: the real receiver and the real app on this machine, and stand-ins for all that is outside them: the camera, Claude and
// the push services. Nothing leaves the machine, nothing costs money, and all of it is gone when it stops.

const APP = Number(process.env.PORT ?? 4120)
const KEY = randomBytes(24).toString('hex')
const here = new URL('..', import.meta.url).pathname
const folder = mkdtempSync(join(tmpdir(), 'lammevakt-demo-'))

async function freePort() {
  const socket = createSocket().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address() as AddressInfo
  socket.close()
  return port
}

/* The camera: a drawn picture every 5 seconds, by FTP. How many lambs are in it stands in a comment in the JPEG, for the stand-in for Claude. */
let lambs = 0
const PICTURES = [readFileSync(new URL('ewe.jpg', import.meta.url)), readFileSync(new URL('lamb.jpg', import.meta.url))]
function picture() {
  const drawn = PICTURES[lambs], comment = Buffer.from(`lambs=${lambs}`)
  const head = Buffer.from([0xff, 0xfe, 0, comment.length + 2])
  return Buffer.concat([drawn.subarray(0, 2), head, comment, drawn.subarray(2)])
}
function sendPicture(ftp: number) {
  const curl = spawn('curl', ['-sS', '--user', 'cam-1:made-up', '-T', '-', `ftp://127.0.0.1:${ftp}/snap.jpg`], { stdio: ['pipe', 'ignore', 'inherit'] })
  curl.stdin.on('error', () => {}).end(picture())
}

async function bodyOf(question: IncomingMessage) {
  const parts: Buffer[] = []
  for await (const part of question) parts.push(part)
  return Buffer.concat(parts)
}

/** What Claude would have said about a drawn picture: it reads the comment, not the drawing. */
function answerAsClaude(body: Buffer) {
  const { model, messages } = JSON.parse(body.toString())
  const image = Buffer.from(messages[0].content[0].source.data, 'base64').toString('latin1', 0, 40)
  const text = JSON.stringify({ lambs: Number(/lambs=(\d)/.exec(image)?.[1]), posture: lambs ? 'lying' : 'upright' })
  return { id: 'msg_stand_in', type: 'message', role: 'assistant', model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1_200, output_tokens: 60 } }
}

const phones: { phone: ReturnType<typeof makePhone>; got: object[] }[] = []
const standIns = createServer(async (question, reply) => {
  const { method, url = '' } = question, body = await bodyOf(question)
  const say = (answer: object, status = 200) => reply.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }).end(JSON.stringify(answer))
  if (method === 'POST' && url === '/v1/messages') return say(answerAsClaude(body))
  if (method === 'POST' && url === '/lamb') return birth(), say({ lambs })
  if (method === 'POST' && url === '/phone') {
    const phone = makePhone()
    phones.push({ phone, got: [] })
    return say({ endpoint: `${standInsUrl}/phone/${phones.length - 1}`, p256dh: phone.p256dh, auth: phone.auth })
  }
  const found = phones[Number(/^\/phone\/(\d+)$/.exec(url)?.[1])]
  if (!found) return say({}, 410) // a phone from an earlier run
  if (method === 'GET') return say(found.got)
  found.got.push(found.phone.read(body))
  say({}, 201)
}).listen(0, '127.0.0.1')
await once(standIns, 'listening')
const standInsUrl = `http://127.0.0.1:${(standIns.address() as AddressInfo).port}`

const [ftp, http] = [await freePort(), await freePort()]
const settings = join(folder, 'settings.toml')
writeFileSync(settings, `key = "${KEY}"
data = "${folder}/data"
[http]
port = ${http}
[ftp]
port = ${ftp}
passive_address = "127.0.0.1"
[alerts]
app = "http://127.0.0.1:${APP}"
[look]
key = "made-up"
sees_barn = "yes"
address = "${standInsUrl}"
seconds = 5
[cameras]
cam-1 = "made-up"
`, { mode: 0o600 })

const pair = makeKeyPair()
const running: ChildProcess[] = []
const start = (command: string, args: string[], options: object) => {
  // Its own process group, since both start children of their own.
  const started = spawn(command, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'], ...options })
  let log = ''
  for (const out of [started.stdout!, started.stderr!]) out.on('data', (text) => {
    log = (log + text).slice(-4_000)
    if (process.env.LOG) process.stderr.write(text)
  })
  started.on('exit', (code) => { if (!isStopping) { console.error(`${command} stopped (${code}):\n${log}`); stop(1) } })
  running.push(started)
}
let isStopping = false
function stop(code = 0) {
  if (isStopping) return
  isStopping = true
  for (const { pid } of running) try { process.kill(-pid!, 'SIGTERM') } catch {}
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
  process.exit(code)
}
process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())

start('uv', ['run', '--frozen', 'python', '-m', 'receiver', settings], { cwd: join(here, 'receiver') })
start(process.execPath, [join(here, 'node_modules/vite/bin/vite.js'), 'dev', '--host', '127.0.0.1', '--strictPort', '--port', String(APP)], {
  cwd: here,
  env: {
    ...process.env, RECEIVER_URL: `http://127.0.0.1:${http}`, RECEIVER_KEY: KEY, DATABASE_URL: 'memory', FARM_CODE: '', CAMERA: 'cam-1', ANTHROPIC_API_KEY: '', CLAUDE_SEES_BARN: '',
    VAPID_PUBLIC_KEY: pair.public, VAPID_PRIVATE_KEY: pair.private, PUSH_STAND_IN: standInsUrl, LAMB_ALERTS: 'yes', VITE_STAND_IN: standInsUrl,
  },
})

/** A link that lets one person in. The name of the host is the browser's own for its cookies, so one browser can be two people. */
async function invite(host: string) {
  for (;;) {
    const answer = await fetch(`http://${host}:${APP}/invitasjon`, { method: 'POST', headers: { authorization: `Bearer ${KEY}` } }).catch(() => undefined)
    if (answer?.ok) return ((await answer.json()) as { link: string }).link
    await new Promise((done) => setTimeout(done, 500))
  }
}
/* A camera to set up on the receiver's page. The page sends a password only to an address on a home network, so the camera needs this machine's own. */
const home = Object.values(networkInterfaces()).flat().find((at) => at?.family === 'IPv4' && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(at.address))?.address
let sentAt = 0 // while this camera sends, the other one doesn't: the page looks at the time between pictures
const camera = home ? await startCamera('lam', 0, false, { host: home, picture: () => { sentAt = Date.now(); return picture() } }) : undefined
async function cameraLink() {
  const answer = await fetch(`http://127.0.0.1:${http}/cameras/cam-1/pass`, { method: 'POST', headers: { authorization: `Bearer ${KEY}` }, body: JSON.stringify({ host: '127.0.0.1', app: `http://127.0.0.1:${APP}` }) })
  return `http://127.0.0.1:${http}/kamera#${((await answer.json()) as { pass: string }).pass}`
}
function birth() {
  if (lambs) return
  lambs = 1
  console.log('A lamb is in the pictures from now on. The app finds it after two looks, in about 10 seconds.')
}

console.log('Starting the receiver and the app …')
const first = await invite('127.0.0.1'), second = await invite('localhost')
sendPicture(ftp)
setInterval(() => { if (Date.now() - sentAt > 20_000) sendPicture(ftp) }, 5_000)
console.log(`
Open each link in a window of its own, side by side. They can be in the same browser.
  Person 1: ${first}
  Person 2: ${second}

${camera ? `Set up a camera: ${await cameraLink()}
  Tap «Let etter kameraet», then «Skriv inn adressen selv». Its address is ${home}:${camera.port} and its password is lam.
  The link lasts 15 minutes. Type k and Enter for a new one.` : 'No camera to set up: this machine is on no home network.'}

Press Enter here, and a lamb is born. Ctrl+C stops it all.
(Without a keyboard: curl -X POST ${standInsUrl}/lamb)
`)
process.stdin.on('data', async (typed) => {
  if (typed.toString().trim() === 'k' && camera) console.log(await cameraLink())
  else birth()
})
