import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960"><rect width="1280" height="960" fill="#345"/><text x="40" y="900" fill="#fff" font-size="48">Generert testbilde, ikke et ekte fjøs</text></svg>'

/** What it uploads: 16 × 12 grey pixels. */
const UPLOAD = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAAMABABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AJAf/9k=', 'base64')

function upload(to: URLSearchParams, user: string, password: string) {
  const curl = spawn('curl', ['-sS', '-m', '10', '--user', `${to.get(user)}:${to.get(password)}`, '-T', '-', new URL('snap.jpg', to.get('ftpAddr')!.replace(/\/$/, `:${to.get('ftpPort')}/`)).href])
  curl.stdin.on('error', () => {}).end(UPLOAD) // it may be refused before it has read the picture
}

/**
 * A stand-in for the farmer's Foscam, with the user `admin`. It answers `snapPicture2` as the CGI guide from 2013 says: a picture,
 * or XML with -2 for a wrong name or password. It takes `setFtpConfig`, and at `testFtpServer` it uploads a picture where it is told
 * to, unless it `refuses` both with -3. By hand: `node --experimental-strip-types e2e/camera.ts <port> <password> [refuses]`.
 */
export async function startCamera(password: string, port = 0, refuses = false) {
  const asked: { url: string; referer?: string }[] = []
  const server = createServer(({ url = '', headers }, answer) => {
    asked.push({ url, referer: headers.referer })
    const { pathname, searchParams } = new URL(url, 'http://camera')
    if (pathname !== '/cgi-bin/CGIProxy.fcgi') return answer.setHeader('Content-Type', 'text/html').end('<title>IPCam Client</title>')
    const cmd = searchParams.get('cmd') ?? ''
    const result = searchParams.get('usr') !== 'admin' || searchParams.get('pwd') !== password ? -2 : cmd === 'snapPicture2' || (!refuses && ['setFtpConfig', 'testFtpServer'].includes(cmd)) ? 0 : -3
    if (result === 0 && cmd === 'testFtpServer') upload(searchParams, 'fptuserName', 'ftppassword')
    if (result === 0 && cmd === 'snapPicture2') answer.setHeader('Content-Type', 'image/svg+xml').end(PICTURE)
    else answer.setHeader('Content-Type', 'text/xml').end(`<CGI_Result><result>${result}</result></CGI_Result>`)
  }).listen(port, '127.0.0.1')
  await once(server, 'listening')
  return { asked, port: (server.address() as AddressInfo).port, stop: () => server.close() }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await startCamera(process.argv[3], Number(process.argv[2]), process.argv[4] === 'refuses')
