import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960"><rect width="1280" height="960" fill="#345"/><text x="40" y="900" fill="#fff" font-size="48">Generert testbilde, ikke et ekte fjøs</text></svg>'

/**
 * A stand-in for the farmer's Foscam, with the user `admin`. It answers `snapPicture2` as the CGI guide from 2013 says: a picture,
 * or XML with -2 for a wrong name or password. By hand: `node --experimental-strip-types e2e/camera.ts <port> <password>`.
 */
export async function startCamera(password: string, port = 0) {
  const asked: { url: string; referer?: string }[] = []
  const server = createServer(({ url = '', headers }, answer) => {
    asked.push({ url, referer: headers.referer })
    const { pathname, searchParams } = new URL(url, 'http://camera')
    if (pathname !== '/cgi-bin/CGIProxy.fcgi') return answer.setHeader('Content-Type', 'text/html').end('<title>IPCam Client</title>')
    const result = searchParams.get('usr') !== 'admin' || searchParams.get('pwd') !== password ? -2 : searchParams.get('cmd') === 'snapPicture2' ? 0 : -3
    if (result === 0) answer.setHeader('Content-Type', 'image/svg+xml').end(PICTURE)
    else answer.setHeader('Content-Type', 'text/xml').end(`<CGI_Result><result>${result}</result></CGI_Result>`)
  }).listen(port, '127.0.0.1')
  await once(server, 'listening')
  return { asked, port: (server.address() as AddressInfo).port, stop: () => server.close() }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await startCamera(process.argv[3], Number(process.argv[2]))
