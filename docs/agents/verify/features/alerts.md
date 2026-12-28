# Varsler: alerts on, the test, one when the pictures stop and one when they are back

`pocs/fjosopptakeren/src/`: `routes/varsler.tsx`, `routes/varsel.ts`, `alerts.ts`, `alerts.server.ts`, `keyPair.server.ts`, and `public/sw.js`. The receiver:
`receiver/receiver/watch.py`. Why: ADR 0011.

## Sub-features

- `/varsler`, from «Gården», and from «Slå på» on «Fjøset» when this phone gets no alerts. That row is on «Fjøset» in every state: over the marks when the place is
  free, else last on the page.
- «Varsler er av.», what they alert about with the receiver's own limit, and «Slå på varsler». A tap and a yes to the phone's question give «Varsler er på.», with the
  focus on the heading, and send a test by itself: «Sender prøvevarsel», «Prøvevarsel sendt 22:08», then «Prøvevarsel kom 22:08» when the phone has shown it.
- 30 seconds without it: «Sendt 22:07, men ikke kommet ennå.» Not sent: «Ikke sendt. Får ikke kontakt med Lammevakt.» «Prøv varselet» sends one more.
- «Slå av varsler» works without contact too.
- The question dismissed: «Ikke slått på. Telefonen har ikke fått lov ennå.» No answer: «Ikke slått på. Får ikke kontakt med Lammevakt.»
- A phone that can't get them has the reason, the steps when there are any, and no button: blocked, an iPhone in Safari, one older than iOS 16.4, a browser without web
  push. The page reads the phone again when it is taken up.
- «Lammevakt leter ikke etter lam ennå» with a way to «Se en natt», and «Når du ikke hører varselet».
- **The pictures stop**: at 10 minutes one alert to each phone with alerts on, «Ingen bilder siden 02:34» / «Grense 10 min uten bilder.» A tap opens «Fjøset», from
  whatever page is open. «Fjøset» says «Varsel sendt 02:44», before that «Ingen varsel ennå», and with alerts off «Ikke varslet på denne telefonen».
- **They are back**: one, «Bildene er tilbake» / «Borte i 37 min, 02:34–03:11.», in the place of the first.
- A push service that is down is tried again until it answers, and the other phones are not told twice for its sake.
- A person who is removed gets none, and gets them again after «Angre».
- With the key pair missing, half there or not belonging together, only alerts fail, and the app's output says why. A phone from another key pair says that alerts are off.
- `/varsel` answers only to the receiver's key, and the key opens nothing else.

## How to get to it

Launch as the [guide](../README.md) and [newest-picture.md](newest-picture.md) say: they give the receiver the app's address and the app a key pair made for this run.
The receiver looks from a minute after its start, every 10 seconds. The gap, without waiting 10 minutes: the script «An older picture» in newest-picture.md with 660.

## Driving it with Playwright

- Notifications are always denied in the headless shell, Playwright's default: launch with `channel: 'chromium'`, and `context.grantPermissions(['notifications'])`.
- Chromium can't reach a push service there. `e2e/phone.ts` gives the page a subscription with a stand-in service at `127.0.0.1` (`giveSubscription`), reads what the app sends to it,
  hands it to the page's service worker (`deliver`), reads the phone's lock screen (`onPhone`) and taps the alert (`tapAlert`).
- `watches: true` in `e2e/barn.ts` starts the receiver hurried: it looks three times a second and tries again after one.
- One alert, not two: wait three seconds after the first, and count again.
- The secrets: search `$QA_DIR/app-log` and `$QA_DIR/log` for both keys, `$KEY` and the push address.
- `e2e/varsler.spec.ts` and `e2e/day-one.spec.ts` do all of this. Evidence: each state at 195, 320, 390 and 1440 px, and what the stand-in got.

## Gotchas

- A real push service, and an iPhone, are only met at the first farm (#1).
- A camera that has never sent anything gives no alert.
- A page's address as the service worker sees it is the one it was loaded with. Walk to another page with a tap, not with `goto`, before you tap an alert.
