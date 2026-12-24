// Can a page on plain HTTP at an IP address copy text? Run with the folder that holds playwright as the first argument.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
const { chromium } = createRequire(process.argv[2] + '/')('playwright')
const server = createServer((_, r) => r.setHeader('Content-Type', 'text/html').end('<button>Kopier</button><textarea></textarea>')).listen(0, '127.0.0.1')
await new Promise((ok) => server.once('listening', ok))
const browser = await chromium.launch({ args: ['--no-proxy-server', `--host-resolver-rules=MAP 203.0.113.5:80 127.0.0.1:${server.address().port}`] })
const page = await browser.newPage()
await page.goto('http://203.0.113.5/')
await page.evaluate(() => document.querySelector('button').addEventListener('click', () => {
  const t = Object.assign(document.createElement('textarea'), { value: 'svaret' })
  document.body.append(t); t.select(); window.copied = document.execCommand('copy'); t.remove()
}))
await page.click('button')
await page.focus('textarea'); await page.keyboard.press('Control+V')
console.log(browser.version(), await page.evaluate(() => ({ isSecureContext, clipboard: typeof navigator.clipboard, execCommand: window.copied, pasted: document.querySelector('textarea').value })))
await browser.close(); server.close()
