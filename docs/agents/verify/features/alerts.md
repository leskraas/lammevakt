# Lammevakt: «Varsler», the alerts and «Gården»

`pocs/fjosopptakeren/src/`: `routes/varsler.tsx`, `routes/garden.tsx`, `alerts.ts`, `alerts.server.ts`, `routes/varsel.ts`, `keyPair.server.ts` and
`db.server.ts`, `public/sw.js`, and the receiver's `watch.py`.

## Sub-features

- **«Gården»**: four rows, «Kameraet», «Varsler», «Hvem er med» and «Se en natt», each with how it stands. No contact: the camera's row says so.
- **«Varsler»**, from «Gården»: «Varsler er av.» with «Slå på varsler», or «Varsler er på.» with «Prøv varselet» and «Slå av varsler». It names the limit
  the receiver has, 10 minutes, and says that Lammevakt does not look for lambs yet.
- **Turning on** sends one test to this phone and no other: «Prøvevarsel sendt 21:40», and «Prøvevarsel kom 21:40» only when this phone has received it.
  After 30 seconds: «Sendt 21:40, men ikke kommet ennå.» No answer: «Ikke slått på. Får ikke kontakt med Lammevakt.», and the button works again.
- **«Slå av varsler»** works at once, also without contact.
- **A receiver that sends none** (`app` is missing in its settings, or it is from before): «Varsler kommer ikke ennå.» on a phone that has turned them
  on, «Kommer ikke ennå» on «Gården», and «Denne telefonen får ingen varsler» with «Se hvorfor» on «Fjøset». No page says that they are on.
- **A phone that can't get them says why**: the question dismissed or refused, an iPhone in Safari, iOS before 16.4, a browser without web push.
- **Pictures stop**: one alert, «Ingen bilder siden 02:34», on each phone. **They are back**: one, «Bildene er tilbake», with how long they were
  gone. A phone that was not reached is told later, alone, and one that is gone (404 or 410) is forgotten.
- **A tap** opens «Fjøset», also when the app stands open on another page.
- A phone the app has lost is stored again when the app is loaded. After a new key pair it says «Varsler er av.».
- With the key pair or `DATABASE_URL` missing or wrong only this fails, and the app's output says why, without the keys or the push address.
- Somebody who is removed gets no more alerts.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, get in as [access.md](access.md) says, and give the app a pair made for this run, never a real one:

```bash
export $(node -e 'const p = crypto.createECDH("prime256v1"), pub = p.generateKeys("base64url")
console.log(`VAPID_PUBLIC_KEY=${pub} VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32), p.getPrivateKey()]).subarray(-32).toString("base64url")}`)')
```

The receiver sends alerts with this in its settings, and `minutes` can be 1 for a quick look:

```toml
[alerts]
app = "http://127.0.0.1:14110"
minutes = 1
```

It begins to look a minute after it starts. Without a receiver that watches, ask the app as the receiver does:

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" -H 'content-type: application/json' "http://127.0.0.1:$APP_PORT/varsel" \
  -d "{\"camera\": \"cam-1\", \"from\": \"$(date -u -d '-11 min' +%FT%T.000Z)\", \"to\": null, \"minutes\": 10}"   # {"told":true}
```

`{"check": true}` is the installer's question: 200 when the key pair and the database are in order, else 503, and it alerts nobody. `{}` gives 400. Another camera gives `404 {"error": "unknown camera"}`, and a wrong key 401.

## Driving it with Playwright

- Notifications are always denied in the headless shell, Playwright's default: launch with `channel: 'chromium'`, and
  `context.grantPermissions(['notifications'])`.
- Chromium here can't reach a push service. `e2e/push.ts` has what stands in for it: `giveSubscription` gives the page a phone at a local
  push service, `turnOn` turns alerts on, `deliver` hands an alert to the page's service worker, `onPhone` reads what stands on the lock screen
  and `tapAlert` taps it. `barn.push` has what the app sent, and `barn.push.answer` what the push service answers.
- The tests: `e2e/day-one.spec.ts` (all of it in one run), `varsler.spec.ts` (the page), `blind.spec.ts` (what the app does when it is told),
  `garden.spec.ts`, and `receiver/tests/` (when it asks).
- The secrets: search every answer for the private key, and `$QA_DIR/app-log` for both keys and the push address.
- Evidence: off, on, not sent, and a phone that can't, at 195, 320, 390 and 1440 px. No key in any of it.

## Gotchas

- Only an address with `https:` to a named machine is stored. A stand-in push service on this machine is named to the app in `PUSH_STAND_IN`, such as `http://127.0.0.1:18098`, as `e2e/barn.ts` does.
- A camera that has never sent a picture gives no alert.
- What a real iPhone does with the alert is only met on one (#1).
