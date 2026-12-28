/** The one part of web-push that is used. The package has no types of its own. */
declare module 'web-push' {
  /** The sealed and signed question to the push service, without sending it. */
  export function generateRequestDetails(
    phone: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: { vapidDetails: { subject: string; publicKey: string; privateKey: string }; TTL: number; urgency: 'high'; topic: string },
  ): { endpoint: string; method: 'POST'; headers: Record<string, string | number>; body: Uint8Array<ArrayBuffer> }
}
