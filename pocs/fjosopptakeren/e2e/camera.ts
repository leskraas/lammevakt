import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

/** A made-up barn, seen from where the camera is turned. */
const draw = ({ x, y, zoom }: { x: number; y: number; zoom: number }) => {
  const [width, height] = [1280 / zoom, 960 / zoom]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960" viewBox="${640 + x - width / 2} ${480 + y - height / 2} ${width} ${height}"><rect x="-4000" y="-4000" width="9280" height="8960" fill="#345"/><path d="M-4000 640H5280V4960H-4000z" fill="#553"/><rect x="240" y="300" width="800" height="520" fill="none" stroke="#a98" stroke-width="18"/><ellipse cx="640" cy="610" rx="190" ry="105" fill="#ccb"/><circle cx="840" cy="540" r="58" fill="#443"/><text x="260" y="880" fill="#fff" font-size="40">Generert testbilde, ikke et ekte fjøs</text></svg>`
}

/** What it uploads: 16 × 12 grey pixels. */
const UPLOAD = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAAMABABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AJAf/9k=', 'base64')

function upload(to: URLSearchParams, user: string, password: string, picture: Buffer) {
  const curl = spawn('curl', ['-sS', '-m', '10', '--user', `${to.get(user)}:${to.get(password)}`, '-T', '-', new URL('snap.jpg', to.get('ftpAddr')!.replace(/\/$/, `:${to.get('ftpPort')}/`)).href])
  curl.stdin.on('error', () => {}).end(picture) // it may be refused before it has read the picture
}

const MOVES: Record<string, [number, number, number]> = { ptzMoveUp: [0, -1, 0], ptzMoveDown: [0, 1, 0], ptzMoveLeft: [-1, 0, 0], ptzMoveRight: [1, 0, 0], zoomIn: [0, 0, 1], zoomOut: [0, 0, -1] }

/**
 * A stand-in for the farmer's Foscam, with the user `admin`. It answers as the CGI guide from 2013 says: `snapPicture2` with a picture,
 * and the rest with XML, with -2 for a wrong name or password and -3 for what it refuses. Everything is off when it starts. It uploads
 * a picture at `testFtpServer`, and then as often as `setScheduleSnapConfig` says, where `setFtpConfig` told it to. It turns and zooms
 * until it is told to stop, and keeps points by name. `refuses`: none of the commands for uploads, or only the two that have a `New` one.
 * `picture`: what it uploads, instead of a few grey pixels.
 * By hand: `node --experimental-strip-types e2e/camera.ts <port> <password> [refuses|refuses-old]`.
 */
export async function startCamera(password: string, port = 0, refuses: boolean | 'old' = false, { host = '127.0.0.1', picture = () => UPLOAD } = {}) {
  const asked: { url: string; referer?: string }[] = []
  const at = { x: 0, y: 0, zoom: 1 }
  const points = new Map<string, { x: number; y: number }>()
  const moving = new Map<string, NodeJS.Timeout>()
  let account: URLSearchParams | undefined
  let byFtp = false
  let timer: NodeJS.Timeout | undefined

  function move(cmd: string) {
    const [x, y, zoom] = MOVES[cmd]
    const part = zoom ? 'zoom' : 'ptz'
    clearInterval(moving.get(part))
    moving.set(part, setInterval(() => {
      at.x = Math.max(-600, Math.min(600, at.x + x * 20))
      at.y = Math.max(-300, Math.min(300, at.y + y * 20))
      at.zoom = Math.max(1, Math.min(4, at.zoom + zoom * 0.05))
    }, 50))
  }
  const halt = (part: string) => {
    clearInterval(moving.get(part))
    moving.delete(part)
  }

  /** Its answer: 0 when it did it. */
  function run(cmd: string, values: URLSearchParams) {
    const name = values.get('name') ?? ''
    if (cmd in MOVES) move(cmd)
    else if (cmd === 'ptzStopRun') halt('ptz')
    else if (cmd === 'zoomStop') halt('zoom')
    else if (cmd === 'ptzAddPresetPoint') {
      if (points.has(name)) return -1
      points.set(name, { x: at.x, y: at.y }) // not the zoom, as the guide says
    } else if (cmd === 'ptzDeletePresetPoint') return points.delete(name) ? 0 : -1
    else if (cmd === 'ptzGotoPresetPoint' || cmd === 'setPTZPrePointForSelfTest') {
      if (!points.has(name)) return -1
      if (cmd === 'ptzGotoPresetPoint') Object.assign(at, points.get(name))
    } else if (cmd === 'setPTZSelfTestMode' || cmd === 'snapPicture2') return 0
    else if (refuses === true || (refuses === 'old' && ['setFtpConfig', 'testFtpServer'].includes(cmd))) return -3
    else if (cmd === 'setFtpConfig' || cmd === 'setFtpConfigNew') account = values
    else if (cmd === 'testFtpServer' || cmd === 'testFtpServerNew') upload(values, 'fptuserName', 'ftppassword', picture())
    else if (cmd === 'setSnapConfig') byFtp = values.get('saveLocation') === '2'
    else if (cmd === 'setScheduleSnapConfig') {
      clearInterval(timer)
      const isAlways = Array.from({ length: 7 }, (_, day) => values.get(`schedule${day}`)).every((day) => day === String(2 ** 48 - 1))
      if (values.get('isEnable') === '1' && isAlways) timer = setInterval(() => { if (account && byFtp) upload(account, 'userName', 'password', picture()) }, Number(values.get('snapInterval')) * 1000)
    } else if (cmd !== 'setMotionDetectConfig') return -3
    return 0
  }

  const server = createServer(({ url = '', headers }, answer) => {
    asked.push({ url, referer: headers.referer })
    const { pathname, searchParams } = new URL(url, 'http://camera')
    if (pathname !== '/cgi-bin/CGIProxy.fcgi') return answer.setHeader('Content-Type', 'text/html').end('<title>IPCam Client</title>')
    const cmd = searchParams.get('cmd') ?? ''
    const result = searchParams.get('usr') !== 'admin' || searchParams.get('pwd') !== password ? -2 : run(cmd, searchParams)
    if (result === 0 && cmd === 'snapPicture2') answer.setHeader('Content-Type', 'image/svg+xml').end(draw(at))
    else answer.setHeader('Content-Type', 'text/xml').end(`<CGI_Result><result>${result}</result></CGI_Result>`)
  }).listen(port, host)
  await once(server, 'listening')
  const stop = () => {
    clearInterval(timer)
    for (const part of [...moving.keys()]) halt(part)
    server.close()
  }
  /** Whether it is turning or zooming now. */
  const isMoving = () => moving.size > 0
  return { asked, at, isMoving, port: (server.address() as AddressInfo).port, stop }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await startCamera(process.argv[3], Number(process.argv[2]), process.argv[4] === 'refuses-old' ? 'old' : process.argv[4] === 'refuses')
