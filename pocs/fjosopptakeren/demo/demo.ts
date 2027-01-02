import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { createServer as createSocket, type AddressInfo } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { startCamera } from '../e2e/camera.ts'
import { fileURLToPath } from 'node:url'
import { makeKeyPair, makePhone } from './phone.ts'

// `pnpm demo`, and `pnpm demo stille` for the silent test: lamb alerts off, and eight made-up nights behind it. The real receiver and the real app on this machine, and stand-ins for all that is outside them: the camera, Claude and
// the push services. Nothing leaves the machine, nothing costs money, and all of it is gone when it stops.

const isQuiet = process.argv[2] === 'stille'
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

/** How the stand-in for Claude behaves: it can be silent, or answer that it can't tell. */
let claude: 'answers' | 'silent' | 'unsure' = 'answers'
/** How many lambs it sees in a drawn picture: it reads the comment, not the drawing. */
function lambsIn(image: string) {
  const comment = Buffer.from(image, 'base64').toString('latin1', 0, 40)
  return { lambs: claude === 'unsure' ? 'unsure' : Number(/lambs=(\d)/.exec(comment)?.[1]), posture: lambs ? 'lying' : 'upright' }
}
/** «Spør»: it knows a few words, and takes the first answer that fits both them and the step. */
const WORDS: [RegExp, string[]][] = [
  [/hører|lyd/, ['quiet']], [/får ingen varsler|slår jeg|slå dem på/, ['tryIt', 'turnOn', 'steps']], [/søy|sau|lamming/, ['animal']], [/godtar/, ['form']], [/passord/, ['password', 'ours']], [/adresse/, ['router', 'where', 'openPc']], [/finner ikke kamera/, ['network']],
  [/FTP/, ['ftp']], [/test/, ['test']], [/bilde|ingenting/, ['motion', 'reboot', 'light', 'wait']], [/rører seg/, ['still']], [/lagre/, ['save', 'preset']],
  [/kobler/, ['open']], [/hvilken/, ['which']], [/program/, ['program']], [/innstilling/, ['setup']], [/slipper/, ['letIn']], [/PC/, ['openPc']], [/bevegelse/, ['detection']],
  [/område/, ['area']], [/Snapshot/, ['snapshot']], [/data/, ['interval']], [/på nytt/, ['reboot']],
]
function helpWith(said: string, choices: string[]) {
  if (claude === 'unsure') return 'unsure'
  for (const [words, answers] of WORDS) {
    const fits = words.test(said) && answers.find((one) => choices.includes(one))
    if (fits) return fits
  }
  return 'unsure'
}
const NUMBERS = ['null', 'en|ett|én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju|syv', 'åtte', 'ni', 'ti', 'elleve', 'tolv']
const numberIn = (word = '') => (/^\d+$/.test(word) ? Number(word) : NUMBERS.findIndex((names) => names.split('|').includes(word)))
/** «Skriv eller si det»: it knows a few words, the numbers to twelve, and times such as 03:14. */
function happened(said: string) {
  const text = said.toLowerCase(), has = (words: RegExp) => words.test(text)
  const what = claude === 'unsure' ? 'unsure' : has(/hjelpe|bør|råd|syk|puster/) ? 'animal' : has(/slå av|fjern|angre|slett/) ? 'app' : has(/avslutt|ferdig/) ? 'finish' : has(/ikke/) ? 'unsure'
    : has(/født|nytt lam/) && has(/pressveer|vannblær/) ? 'several' : has(/lam(met|ma)? (er )?(født|kom)|nytt lam|født/) ? 'lamb' : has(/press/) ? 'straining' : has(/vannblær|vannet/) ? 'water bag' : has(/i gang|begynt/) ? 'begun' : 'unsure'
  const ago = /for (?:(\S+) min|(en halv)time|(\S+) time)/.exec(text), clock = /\b(\d{1,2})[:.](\d\d)\b/.exec(text)
  return {
    what, when: ago ? 'minutes' : clock ? 'clock' : has(/i natt|siden|i sta/) ? 'unclear' : 'now',
    minutes: ago ? (ago[1] ? numberIn(ago[1]) : ago[2] ? 30 : numberIn(ago[3]) * 60) : null, clock: clock && !ago ? `${clock[1].padStart(2, '0')}:${clock[2]}` : null,
    where: /(?:binge|søye) \S+/.exec(text)?.[0] ?? null, lambs: what === 'lamb' ? Math.max(1, numberIn(/(\S+) lam/.exec(text)?.[1])) : null,
  }
}
/** What Claude would have said. The form it must answer in tells which question it is: lambs in a picture, «Spør», «Skriv eller si det», or «Vis meg skjermen», where every photo is of the same screen. */
function answerAsClaude(body: Buffer) {
  const { model, messages, output_config } = JSON.parse(body.toString()), [asked] = messages[0].content, { answer, name, what } = output_config.format.schema.properties
  const text = JSON.stringify(
    what ? happened(asked.text) : answer ? { answer: helpWith(asked.text, answer.enum) }
      : name ? (claude === 'unsure' ? { name: 'unsure', where: 'unsure' } : { name: 'FTP Settings', where: 'bottom of a list' })
        : lambsIn(asked.source.data))
  return { id: 'msg_stand_in', type: 'message', role: 'assistant', model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1_200, output_tokens: 60 } }
}

/** The stand-in for Pushover: it keeps what rings, until it is confirmed on the page, called off, or its time is out. */
const rung: { receipt: string; title: string; until: number; confirmedAt?: number; isOff?: boolean }[] = []
const ringing = () => rung.find(({ until, confirmedAt, isOff }) => !confirmedAt && !isOff && until > Date.now())
function answerAsPushover(url: string, body: Buffer) {
  const [, receipt, isCancel] = /^\/1\/receipts\/(\w+?)(\/cancel)?\.json/.exec(url) ?? [], found = rung.find((one) => one.receipt === receipt)
  if (found && isCancel) return (found.isOff = true), { status: 1 }
  if (found) return { status: 1, acknowledged: found.confirmedAt ? 1 : 0, acknowledged_at: Math.floor((found.confirmedAt ?? 0) / 1_000), expired: found.until < Date.now() || found.isOff ? 1 : 0 }
  const said = new URLSearchParams(body.toString()), made = { receipt: randomBytes(15).toString('hex'), title: said.get('title')!, until: Date.now() + Number(said.get('expire')) * 1_000 }
  rung.push(made)
  console.log(`The emergency alert would ring now: «${said.get('title')}». ${said.get('message')}`)
  return { status: 1, receipt: made.receipt }
}

let isPushDown = false // the push services take nothing, and neither does Pushover
const phones: { phone: ReturnType<typeof makePhone>; got: object[] }[] = []
const standIns = createServer(async (question, reply) => {
  const { method, url = '' } = question, body = await bodyOf(question)
  const say = (answer: object, status = 200) => reply.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }).end(JSON.stringify(answer))
  if (method === 'POST' && (url === '/push/down' || url === '/push/up')) return (isPushDown = url === '/push/down'), say({ isPushDown })
  if (url.startsWith('/1/') && isPushDown) return say({ status: 0 }, 503)
  if (url.startsWith('/1/')) return say(answerAsPushover(url, body))
  if (url === '/pushover') {
    const now = ringing()
    if (method === 'POST' && now) now.confirmedAt = Date.now()
    return say({ title: ringing()?.title ?? null })
  }
  if (method === 'POST' && url.startsWith('/claude/')) return (claude = url.slice(8) as typeof claude), say({ claude })
  if (method === 'POST' && url === '/v1/messages' && claude === 'silent') return say({ type: 'error', error: { type: 'overloaded_error', message: 'made up' } }, 529)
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
  if (isPushDown) return say({}, 503)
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

if (isQuiet) {
  const seeding = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', fileURLToPath(new URL('seed.ts', import.meta.url)), folder], { stdio: 'inherit' })
  const [code] = await once(seeding, 'exit')
  if (code) process.exit(code)
}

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
    ...process.env, RECEIVER_URL: `http://127.0.0.1:${http}`, RECEIVER_KEY: KEY, DATABASE_URL: isQuiet ? `memory:${folder}/app` : 'memory', FARM_CODE: '', CAMERA: 'cam-1', CLAUDE_SEES_BARN: '',
    ANTHROPIC_API_KEY: 'made-up', CLAUDE_STAND_IN: standInsUrl, // never the one without the other: then the app would ask the real Claude
    VAPID_PUBLIC_KEY: pair.public, VAPID_PRIVATE_KEY: pair.private, PUSH_STAND_IN: standInsUrl, LAMB_ALERTS: isQuiet ? '' : 'yes', PUSHOVER_TOKEN: 'made-up', PUSHOVER_USER: 'made-up', PUSHOVER_STAND_IN: standInsUrl, VITE_STAND_IN: standInsUrl,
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
  return `http://127.0.0.1:${http}/kamera#${((await answer.json()) as { pass: string }).pass}.spor`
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
  The link lasts 15 minutes. Type k and Enter for a new one. «Spør» there opens the app, so use the browser of person 1.` : 'No camera to set up: this machine is on no home network.'}

Press Enter here, and a lamb is born. Ctrl+C stops it all.${isQuiet ? ' It is only noted: lamb alerts are off.' : ''}
Type s and Enter, and what looks for lambs stops answering. Type u, and it can't tell. Either gives an alert after a minute. Type a, and it answers again.
Type p and Enter, and no alert gets through. Type it once more, and they do.
An alert about a limit: start a lambing under «Fødsler», and move its start 1 h 49 min back, in two goes. It comes within two minutes.
(Without a keyboard: curl -X POST ${standInsUrl}/lamb, or /claude/silent, /claude/unsure, /claude/answers, /push/down and /push/up)
`)
const MODES = { s: 'silent', u: 'unsure', a: 'answers' } as const
process.stdin.on('data', async (typed) => {
  const said = typed.toString().trim()
  if (said === 'k' && camera) console.log(await cameraLink())
  else if (said === 'p') console.log((isPushDown = !isPushDown) ? 'No alert gets through from now on.' : 'Alerts get through again.')
  else if (said in MODES) claude = MODES[said as keyof typeof MODES]
  else birth()
})
