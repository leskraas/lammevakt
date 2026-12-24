# Fjøset: «Varsler»

`pocs/fjosopptakeren/src/`: `routes/varsler.tsx`, `alerts.ts`, `keyPair.server.ts` and `db.server.ts`. `public/sw.js` does nothing yet.

## Sub-features

- `/varsler`, by its address: no page links to it, and nothing is sent yet (#20).
- «Varsler er av», with the focus on the `h1`, and «Slå på varsler», 184 px from the top at 390 px. The page is empty under the back link until
  the script has read the phone.
- A tap and a yes to the phone's question store the phone's subscription: «Slår på» for at least 600 ms, then «Varsler er på» with the
  focus on the `h1`, also after a reload. The button's place is empty. The same phone is one row, and two phones are two.
- Refused, or no answer within 10 seconds of the phone's yes: «Ikke slått på. Får ikke kontakt med Lammevakt.» under the button, which tries again.
- With the key pair missing, half there or not belonging together, or `DATABASE_URL` wrong, only this fails, and the app's output says why.
- Only an address with `https:`, or `http:` to 127.0.0.1, is stored.

Not here yet: words for a phone that says no or can't, where the button just comes back; turning off; the test alert.
Nor does a phone with alerts on notice a new key pair: it still says «Varsler er på», without a button.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, with `DATABASE_URL=memory` and a pair made for this run, never a real one:

```bash
export $(node -e 'const p = crypto.createECDH("prime256v1"), pub = p.generateKeys("base64url")
console.log(`VAPID_PUBLIC_KEY=${pub} VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32), p.getPrivateKey()]).subarray(-32).toString("base64url")}`)')
```

## Driving it with Playwright

- Notifications are always denied in the headless shell, Playwright's default: launch with `channel: 'chromium'`, and
  `context.grantPermissions(['notifications'])`.
- Chromium can't subscribe there: replace `PushManager.prototype.subscribe` and `getSubscription` in `addInitScript`, as `openAlerts` in
  `e2e/varsler.spec.ts` does. That file does all of this.
- What was stored is the answer to the POST to `/_serverFn/`: the `id` of the row.
- The secrets: search every answer for the private key, and `$QA_DIR/app-log` for both keys and the push address.
- Evidence: off, not turned on, and on at 195, 320, 390 and 1440 px, and the `id`s. No key in any of it.
