import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { inspect } from 'node:util'
import { expect, test } from '@playwright/test'
import { askCamera, countTry } from '../src/receiver.server'
import { KEY } from './barn'

test('whatever goes wrong with the receiver, the caller hears only "No answer" and the log says why, without the key', async () => {
  const keys: (string | undefined)[] = []
  let toTry = ''
  // Stands in for the receiver, since the real one never answers like this.
  const receiver = createServer((asked, answer) => {
    keys.push(asked.headers.authorization)
    if (asked.url!.startsWith('/code/')) answer.end(toTry)
    else if (asked.url!.endsWith('/newest')) answer.end('<html>')
    else answer.writeHead(200, { 'content-length': 5_000 }).write('half a picture') // and never the rest
  }).listen(0, '127.0.0.1')
  await once(receiver, 'listening')
  const { error } = console
  let log = ''
  console.error = (...said) => (log += inspect(said))
  Object.assign(process.env, { RECEIVER_URL: `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`, RECEIVER_KEY: `${KEY}\n` })
  try {
    await expect(askCamera('newest', (answer) => answer.json())).rejects.toThrow(/^No answer$/)
    expect(log).toContain('not valid JSON')
    for (const [answer, why] of [
      ['{}', 'makes no sense'], ['null', 'TypeError'], ['{"answer":"in"}', 'makes no sense'], // «in» for a wrong code
      ['{"answer":"refused"}', 'lacks a time'], ['{"answer":"refused","until":"soon"}', 'lacks a time'],
    ]) {
      toTry = answer
      const before = log.length
      await expect(countTry(false), answer).rejects.toThrow(/^No answer$/)
      expect(log.slice(before), answer).toContain(why)
    }
    await expect(askCamera('pictures/a', (answer) => answer.arrayBuffer())).rejects.toThrow(/^No answer$/)
    expect(log).toContain('TimeoutError')
    receiver.closeAllConnections()
    await new Promise((closed) => receiver.close(closed))
    await expect(askCamera('newest', (answer) => answer.json())).rejects.toThrow(/^No answer$/)
    expect(log).toContain('ECONNREFUSED')
    expect(new Set(keys)).toEqual(new Set([`Bearer ${KEY}`]))
    expect(log).not.toContain(KEY)
  } finally {
    console.error = error
    delete process.env.RECEIVER_URL
    delete process.env.RECEIVER_KEY
    receiver.closeAllConnections()
    receiver.close()
  }
})
