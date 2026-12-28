import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Page } from '@playwright/test'
import { test as base } from './barn'

export type Alert = { title: string; body: string; tag: string; open: string; id?: string }
type Phone = {
  address: string
  /** What the phone gives the app. */
  subscription: { endpoint: string; p256dh: string; auth: string }
  /** What the push service took for this phone, opened with the phone's own keys, in order. */
  alerts: Alert[]
}
export type Push = {
  phone: (name?: string) => Phone
  /** How the service answers for this phone from now on: a status, or `silent`. */
  answer: (phone: Phone, status: number | 'silent') => void
  /** Every question, also those it refused. */
  asked: { path: string; headers: IncomingHttpHeaders }[]
}

/** A push service on this machine: no alert goes to a real one. It opens each alert as the phone would (RFC 8291). */
export const test = base.extend<{ push: Push }>({
  push: async ({}, use) => {
    const phones = new Map<string, { phone: Phone; open: (body: Buffer) => string; status: number | 'silent' }>()
    const asked: Push['asked'] = []
    const service = createServer(async (question, reply) => {
      const parts: Buffer[] = []
      for await (const part of question) parts.push(part)
      asked.push({ path: question.url!, headers: question.headers })
      const known = phones.get(question.url!)
      if (known?.status === 'silent') return
      const status = known?.status ?? 404
      if (status === 201) known!.phone.alerts.push(JSON.parse(known!.open(Buffer.concat(parts))))
      reply.writeHead(status, status === 307 ? { location: '/elsewhere' } : {}).end()
    }).listen(0, '127.0.0.1')
    await once(service, 'listening')
    const { port } = service.address() as AddressInfo
    await use({
      asked,
      phone(name = randomBytes(8).toString('hex')) {
        const keys = createECDH('prime256v1')
        const mine = keys.generateKeys()
        const auth = randomBytes(16)
        const open = (body: Buffer) => {
          const theirs = body.subarray(21, 21 + body[20])
          const secret = hkdfSync('sha256', keys.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), mine, theirs]), 32)
          const derive = (what: string, length: number) => Buffer.from(hkdfSync('sha256', Buffer.from(secret), body.subarray(0, 16), `Content-Encoding: ${what}\0`, length))
          const sealed = body.subarray(21 + body[20])
          const box = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12)).setAuthTag(sealed.subarray(-16))
          const plain = Buffer.concat([box.update(sealed.subarray(0, -16)), box.final()])
          return plain.subarray(0, plain.lastIndexOf(2)).toString()
        }
        const address = `http://127.0.0.1:${port}/${name}`
        const phone: Phone = { address, alerts: [], subscription: { endpoint: address, p256dh: mine.toString('base64url'), auth: auth.toString('base64url') } }
        phones.set(`/${name}`, { phone, open, status: 201 })
        return phone
      },
      answer(phone, status) { phones.get(new URL(phone.address).pathname)!.status = status },
    })
    service.close()
    service.closeAllConnections()
  },
})

/**
 * Chromium here can't subscribe, so this stands in for its part, with the browser's rules: a subscription keeps its key, and one that is ended
 * gives way to a new address. The phone's own page says yes to alerts. `addresses`: what the push service gives this phone, one after the other.
 */
export async function standInForPush(page: Page, phones: Phone[], permission: 'granted' | 'default' | 'denied' = 'granted') {
  if (permission === 'granted') await page.context().grantPermissions(['notifications'])
  await page.addInitScript(([subscriptions, permission]) => {
    if (permission !== 'granted') { // Chromium run by a test never asks
      Object.defineProperty(Notification, 'permission', { get: () => permission })
      Notification.requestPermission = async () => permission
    }
    const held = (): PushSubscription | null => {
      const { given, key } = JSON.parse(localStorage.getItem('push') ?? '{}')
      const mine = subscriptions[given]
      return mine ? ({
        endpoint: mine.endpoint,
        options: { applicationServerKey: Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (sign) => sign.charCodeAt(0)).buffer },
        toJSON: () => ({ endpoint: mine.endpoint, keys: { p256dh: mine.p256dh, auth: mine.auth } }),
        unsubscribe: async () => (localStorage.removeItem('push'), true),
      } as unknown as PushSubscription) : null
    }
    PushManager.prototype.getSubscription = async () => held()
    PushManager.prototype.subscribe = async (options) => {
      const key = options!.applicationServerKey as string
      if (held()) {
        if (JSON.parse(localStorage.getItem('push')!).key !== key) throw new DOMException('Another key', 'InvalidStateError')
        return held()!
      }
      const given = Number(localStorage.getItem('given') ?? 0)
      localStorage.setItem('given', String(Math.min(given + 1, subscriptions.length - 1)))
      localStorage.setItem('push', JSON.stringify({ given, key }))
      return held()!
    }
  }, [phones.map(({ subscription }) => subscription), permission] as const)
}

/** Gives the page's service worker this alert, as the phone does when it comes from the push service. On a busy machine Chromium loses one now and then, before the worker hears of it. */
export async function deliver(page: Page, alert: Alert | string) {
  const phone = await page.context().newCDPSession(page)
  const registered = new Promise<string>((resolve) => phone.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    const active = versions.find(({ status }) => status === 'activated')
    if (active) resolve(active.registrationId)
  }))
  await phone.send('ServiceWorker.enable')
  const message = { origin: new URL(page.url()).origin, registrationId: await registered, data: typeof alert === 'string' ? alert : JSON.stringify(alert) }
  const heard = () => page.context().serviceWorkers()[0].evaluate(() => {
    const worker = self as unknown as { heard?: number; addEventListener: typeof addEventListener }
    if (worker.heard === undefined) worker.addEventListener('push', () => worker.heard!++)
    return (worker.heard ??= 0)
  })
  const before = await heard()
  for (let i = 0; i < 5 && (await heard()) === before; i++) {
    await phone.send('ServiceWorker.deliverPushMessage', message)
    for (let wait = 0; wait < 20 && (await heard()) === before; wait++) await page.waitForTimeout(50)
  }
}
