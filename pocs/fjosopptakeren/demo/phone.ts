import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'

/** A key pair for web push, made up on each run. */
export function makeKeyPair() {
  const pair = createECDH('prime256v1')
  const publicKey = pair.generateKeys('base64url')
  const short = pair.getPrivateKey() // without the zeros in front
  return { public: publicKey, private: Buffer.concat([Buffer.alloc(32 - short.length), short]).toString('base64url') }
}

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
