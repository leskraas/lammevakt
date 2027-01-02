# Verifying lammevakt

Each POC has its own file in `features/`: how QA launches it, drives it on a
phone viewport with Playwright, and what counts as evidence.

- `pocs/fjosopptakeren`, Lammevakt. Its first page, «Fjøset»: drive it on a phone viewport
  with Playwright, with a receiver behind it: [features/newest-picture.md](features/newest-picture.md).
  Its page «Natta», the last day: [features/natta.md](features/natta.md).
  Its page «Tall for 7 dager»: [features/numbers.md](features/numbers.md).
  Its page «Koble til kamera»: [features/connect-camera.md](features/connect-camera.md).
  «Bruk en PC» under it, the steps on a PC: [features/pc-way.md](features/pc-way.md).
  «Lam født nå» and «Måtte hjelpe», also in the ten minutes, and its page «Merkinger»: [features/marks.md](features/marks.md).
  «Varsler» and the alerts that come, and «Gården», which leads there: [features/alerts.md](features/alerts.md).
  Who gets in, and how to get in for a test: [features/access.md](features/access.md).
  «Se en natt», the example night: [features/se-en-natt.md](features/se-en-natt.md).
  Every picture from ten minutes: [features/ten-minutes.md](features/ten-minutes.md).
- `pocs/fjosopptakeren`, the receiver, has no screen but the one below. Drive it over FTP and HTTP:
  [features/receiver.md](features/receiver.md). The sections below are its own.
  Putting it online has its own: [features/receiver-online.md](features/receiver-online.md).
- `pocs/fjosopptakeren`, the page «Koble til kamera» on the receiver, with a stand-in camera: [features/camera-page.md](features/camera-page.md).
- `pocs/fodselsuret`: drive it on a phone viewport with Playwright: [features/fodselsuret.md](features/fodselsuret.md).
- `pocs/nytt-lam` has only commands so far, no screen. Never give `--real`, it spends the owner's money:
  [features/nytt-lam-picture-test.md](features/nytt-lam-picture-test.md).

## Launch

Needs `uv`. From the repo root, with made-up secrets and a free port:

```bash
export QA_DIR=$(mktemp -d) PORT=18080 FTP_PORT=12121 KEY=qa-key
cat > "$QA_DIR/settings.toml" <<EOF
key = "$KEY"
data = "$QA_DIR/data"
[http]
port = $PORT
[ftp]
port = $FTP_PORT
passive_address = "127.0.0.1"
passive_ports = [21000, 21099]
[cameras]
cam-1 = "qa-password"
cam-2 = "qa-password"
EOF
(cd pocs/fjosopptakeren/receiver && exec uv run --frozen python -m receiver "$QA_DIR/settings.toml") 2> "$QA_DIR/log" & RECEIVER=$!
until grep -q "receiver ready" "$QA_DIR/log"; do sleep 0.2; done
```

If the loop does not end, `$QA_DIR/log` says why the receiver did not start.

## Doctor

`git status --short --branch` shows the branch under test, and
`curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$PORT/"` prints
`401`.

## Evidence

The `curl -i` answers and `$QA_DIR/log`, copied to the evidence folder.
Never use the farm's camera, a real key or production: upload generated
sample images to a local receiver.

## Budgets

Set from what the pages do on 2026-12-28. `pnpm --dir pocs/fjosopptakeren test` measures them all.

| What | Limit |
| --- | --- |
| Questions to `/_serverFn/` (GET) while «Fjøset» or «Koble til kamera» is open | 1 every 5 seconds, 0 while the phone is asleep, 1 when it becomes visible again, 1 at once when a gap is over, and 1 for each tap on «Prøv igjen» unless one is on its way; a tap on «Let etter kameraet» asks 1 POST, unless one is on its way |
| Questions to `/_serverFn/` (POST) for each picture that comes while «Koble til kamera» is open, and for any other picture | 1 until «Stemmer ikke» is tapped, and none after; 0, as for all pictures without the two settings |
| Questions to `/_serverFn/` (GET) from «Bruk en PC» | as «Koble til kamera» on the phone's address page and the last step, 1 when the FTP step opens and 1 for each tap on its «Prøv igjen», 0 on the other steps |
| Questions to `/kamera/pass` from the receiver's page | 1 when the password step opens, 1 for each tap on «Send bilder hit», then 1 every 3 seconds until a login or the pass is out of time, at most 15 minutes; 0 without a pass |
| Saves (POST to `/_serverFn/`) for each mark on «Fjøset» or in ten minutes, and questions to the database while «Fjøset» or ten minutes is open | 1, and 1 more for each new tap on one that is not stored; 0 |
| Questions to `/_serverFn/` when «Merkinger» is opened, each with one query to the database, and pictures fetched, also with 60 marks | 1, and 1 for each tap on «Prøv igjen»; none when it becomes visible again; 0 pictures |
| What takes a mark back (POST to `/_serverFn/`) | 1 for each tap on «Angre» or its «Prøv igjen», unless one is on its way |
| Questions to `/_serverFn/` when «Varsler» is opened, for a tap on «Slå på varsler», on «Prøv varselet» and on «Slå av varsler» | 1 for the limit, and 1 save when alerts are on; 1 for the key, 1 save and 1 test; 1; 1 |
| Saves (POST to `/_serverFn/`) from any other page of a phone with alerts on | 1 each time the app is loaded, and none while a page stays open; 0 with alerts off |
| Whether a Home Screen app waits for a yes (POST to `/_serverFn/`, one query to the database), from Safari on an iPhone alone | 1 when the app is loaded and 1 when it is taken up again; 0 while a page stays open, and in every other browser |
| Questions to `/_serverFn/` when «Gården» is opened, when it is taken up again, and while it stays open | 1 to the receiver and 1 to the database, with 1 save more when the app is loaded there with alerts on; 2; 0 |
| Questions to the database for the person's own access while the receiver answers | 0 |
| Questions from «Se en natt», of any kind, after it has loaded | 0 |
| Alerts for one gap to one phone | 1 when the pictures stop and 1 when they are back |
| Questions to `/_serverFn/` when «Natta» is opened, and the size of the first answer | 1, and 1 for the marks when it has its answer, with one query to the database; under 20 kB for a day without gaps; under 35 kB with 144 gaps, the most a day can have |
| Questions to `/_serverFn/` when ten minutes are opened from «Natta», for each ten minutes gone on into, for ones that are over gone back into, and on the way back to «Natta» | 1, 1, 0, 0 |
| Questions to `/_serverFn/` while «Natta», or ten minutes opened from it, stays open | when it becomes visible again 1, and 1 for the marks when that has its answer; and 1 for each tap on «Prøv igjen» |
| Small pictures (`/bilde/<id>`) fetched when «Natta» is opened at 390 × 844 with 17,280 pictures | 24 of 145 |
| Questions to `/_serverFn/` from «Tall for 7 dager» | 1 when opened, 1 when it becomes visible again and 1 for each tap on «Prøv igjen», and only the last one still waits |
| Pictures fetched when ten minutes are opened by their address, for each step on inside them, for the step into the next, and in a drag for each place the finger rests | at most 4 (that one, the next two and the previous one), 1, 2 and 4 |
| Whole downloads of one picture (`/bilde/<id>`) while «Fjøset», «Koble til kamera» or the last step of «Bruk en PC» is open, and from when «Natta» is opened until it is left, ten minutes included, counted apart. One given up on the way does not count | 1, 1 |
| Requests for a picture that can't be fetched | 1 ahead, 1 each time it is stepped to, and 1 for each tap on «Prøv igjen» |
| axe findings, `serious` or `critical`, in any state | 0 |

## The picture script

`bash docs/agents/verify/screens.sh <folder>` takes every screen of both apps and of the receiver's page, at 390 and 1440 px, for the
master sketch (the `app-map` branch). It takes about a minute and a half, needs `uv`, `pnpm` and `curl`, uses free ports and made-up data, and
stops what it starts. It fails when a screen is not taken.

- The list of screens and states is `SCREENS` in `pocs/fjosopptakeren/screens/screens.ts`, and `lammevakt.spec.ts` and `fodselsuret.spec.ts` beside it
  walk to them. A PR that adds, removes or moves a screen changes both, with the `id` the screen has on the master sketch.
  It fails too when a link leads to an address that is not in the list, or a button named in `go` is not on the page.
- The same commit gives the same bytes on the same machine: the clocks of the browser, the app and the receiver stand still at `NOW`, what the app draws by lot is
  the same each time, and the apps have names instead of ports. Run it twice and compare with `cmp` after a change. Another Chromium or other fonts give other bytes.
- Since the clock stands still, what waits for it never comes: Fødselsuret takes no tap for 600 ms after its list changed, so open the link's address instead.
- The text «made-up» as a password and the QR codes are made for the run, and open nothing.
- To take some of them while you work, after a build: `SCREENS_FOLDER=<folder> pnpm exec playwright test --config screens.config.ts -g Fødselsuret`, in `pocs/fjosopptakeren`.
  It takes the others away from the folder, and ends with «Not taken».

## Cleanup

`kill $RECEIVER` in the shell that launched it, then `rm -r "$QA_DIR"`.
