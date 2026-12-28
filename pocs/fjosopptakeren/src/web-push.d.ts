/** The part of web-push we use. It comes without types. */
declare module 'web-push' {
  export function generateRequestDetails(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: { vapidDetails: { subject: string; publicKey: string; privateKey: string }; TTL: number; urgency: 'high'; topic: string },
  ): { headers: Record<string, string>; body: Uint8Array<ArrayBuffer> }
}
