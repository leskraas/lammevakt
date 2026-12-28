# Fjøset: «Varsler», and the alerts

`pocs/fjosopptakeren/`: `src/routes/varsler.tsx`, `src/alerts.ts`, `src/alerts.server.ts`, `src/routes/varsel.ts`, `src/keyPair.server.ts`,
`public/sw.js`, and the receiver's `watch.py` and `app.py` (ADR 0011).

## Sub-features

- `/varsler`, from «Gården». Empty under the back link until the phone has been read, then «Varsler er av.» or «Varsler er på.» with the focus on it.
- «Slå på varsler»: «Slår på», then «Varsler er på.», light around the edge for 3 s, and a test alert by itself. Not stored: «Ikke slått på. …».
- The test: «Sender prøvevarsel», «Prøvevarsel sendt 22:08», then «Prøvevarsel kom 22:08» once the service worker has shown it, also after a reload.
  «Sendt 22:07, men ikke kommet ennå.» after 30 s, and «Ikke sendt. …» when the push service or the app fails.
- «Slå av varsler»: one of the phone and the app is enough. With neither, «Ikke slått av. …», and it still says «Varsler er på.».
- A phone that can't: blocked, Safari on an iPhone, an iPhone before iOS 16.4, a browser without web push. No button, and what to do.
- A phone with alerts on asks the app whether they still get there, when Lammevakt is opened, at most once an hour, and each time «Varsler» is opened.
  Lost at the app: it subscribes again by itself. Another key pair: off. No answer: the last known state stands.
- The limit in the text is the receiver's. No answer: «på en stund». A receiver that asks for no alerts: «Lammevakt varsler ikke ennå når bildene stopper. …».
- The receiver looks every 10 seconds, from a minute after its start. After `minutes` without a picture it asks the app once for «Ingen bilder siden 02:34»,
  and after the first new picture for «Bildene er tilbake». Not yes: again every 30 s for an hour, then every 15 minutes. A restart repeats nothing.
- The app says yes when every phone has it or is gone for good. One that fails is told again alone. A removed person hears nothing.

## How to get to it

`pnpm --dir pocs/fjosopptakeren exec playwright test varsler blind` does all of it, with the receiver's own tests in `receiver/tests/test_watch.py`.
By hand, launch as [newest-picture.md](newest-picture.md) says, with `DATABASE_URL=memory`, `[alerts]` with `app = "http://127.0.0.1:<port>"` in the
receiver's settings, and a pair made for this run, never a real one:

```bash
export $(node -e 'const p = crypto.createECDH("prime256v1"), pub = p.generateKeys("base64url")
console.log(`VAPID_PUBLIC_KEY=${pub} VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32), p.getPrivateKey()]).subarray(-32).toString("base64url")}`)')
```

## Driving it with Playwright

- Notifications are always denied in the headless shell, Playwright's default: launch with `channel: 'chromium'`.
- Chromium can't subscribe there. `e2e/push.ts` stands in for its part (`standInForPush`), has a push service on this machine that opens each alert
  with the phone's keys (`push.phone().alerts`), and hands one to the service worker (`deliver`). Never send to a real push service.
- `test.use({ alerts: true })` gives the receiver the app's address, and makes it look twice a second. `barn.age(11 * 60)` stops the pictures.
- What a tap opens: `getNotifications()` in the service worker, and a `notificationclick` with it.
- The secrets: search every answer for the private key, and the log for both keys, the receiver's key and the push address.
- Not tried here: a real iPhone, a real push service, and sound or Focus.
