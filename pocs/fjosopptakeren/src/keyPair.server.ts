import { createECDH } from 'node:crypto'

/** What is wrong with the pair, without either key, or nothing. */
function fault(publicKey: string, privateKey: string) {
  if (!/^[\w-]{87}$/.test(publicKey)) return 'VAPID_PUBLIC_KEY must be set to the public key of the pair'
  if (!/^[\w-]{43}$/.test(privateKey)) return 'VAPID_PRIVATE_KEY must be set to the private key of the pair'
  const pair = createECDH('prime256v1')
  try {
    pair.setPrivateKey(privateKey, 'base64url')
  } catch {
    return 'VAPID_PRIVATE_KEY is not a private key'
  }
  // web-push signs with two that don't match without a word, and then no phone gets the alert.
  if (pair.getPublicKey('base64url') !== publicKey) return 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY do not belong together'
}

/** The pair the alerts are signed with. When a setting is wrong, only the log says why. */
export function keyPair() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY ?? '').trim()
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim()
  const wrong = fault(publicKey, privateKey)
  if (!wrong) return { publicKey, privateKey }
  console.error(wrong)
  throw new Error('No key pair')
}

/** The half that each phone gets. */
export const publicKey = () => keyPair().publicKey
