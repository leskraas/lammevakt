# Verifying lammevakt

Each POC has its own file in `features/`: how QA launches it, drives it on a
phone viewport with Playwright, and what counts as evidence.

- `pocs/fjosopptakeren` is Lammevakt, the farmer's app. Drive it on a phone viewport with Playwright, with a receiver behind it.
  - «Fjøset», and how to launch the app: [features/newest-picture.md](features/newest-picture.md).
  - Who gets in, «Hvem er med», «Inviter noen» and a PC or a new phone: [features/access.md](features/access.md).
  - «Lam født nå» and «Måtte hjelpe», also in the ten minutes, and «Merkinger»: [features/marks.md](features/marks.md).
  - «Varsler», and the alerts when pictures stop and are back: [features/alerts.md](features/alerts.md).
  - «Gården» and «Kameraet»: [features/farm.md](features/farm.md). «Se en natt»: [features/example-night.md](features/example-night.md).
  - «Natta»: [features/natta.md](features/natta.md), every picture from ten minutes: [features/ten-minutes.md](features/ten-minutes.md),
    «Tall for 7 dager»: [features/numbers.md](features/numbers.md).
  - «Koble til kamera»: [features/connect-camera.md](features/connect-camera.md), and «Bruk en PC» under it, the steps on a PC: [features/pc-way.md](features/pc-way.md).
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
export QA_DIR=$(mktemp -d) PORT=18080 FTP_PORT=12121 APP_PORT=14110 KEY=qa-key
cat > "$QA_DIR/settings.toml" <<EOF
key = "$KEY"
data = "$QA_DIR/data"
[http]
port = $PORT
[ftp]
port = $FTP_PORT
passive_address = "127.0.0.1"
passive_ports = [21000, 21099]
[alerts]
app = "http://127.0.0.1:$APP_PORT"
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

For every page of Lammevakt, set from what they do on 2026-12-28. `pnpm --dir pocs/fjosopptakeren test` measures them all.

| What | Limit |
| --- | --- |
| Questions to `/_serverFn/` (GET) while «Fjøset», «Kameraet» or «Koble til kamera» is open | 1 every 5 seconds, 0 while the phone is asleep, 1 when it becomes visible again, and 1 for each tap on «Prøv igjen» unless one is on its way; a tap on «Let etter kameraet» asks 1 POST, unless one is on its way |
| Questions to `/_serverFn/` (POST) for each picture that comes while «Koble til kamera» is open, and for any other picture | 1 until «Stemmer ikke» is tapped, and none after; 0, as for all pictures without the two settings |
| Questions to `/_serverFn/` (GET) from «Bruk en PC» | as «Koble til kamera» on the phone's address page and the last step, 1 when the FTP step opens and 1 for each tap on its «Prøv igjen», 0 on the other steps |
| Questions to `/kamera/pass` from the receiver's page | 1 when the password step opens, 1 for each tap on «Send bilder hit», then 1 every 3 seconds until a login or the pass is out of time, at most 15 minutes; 0 without a pass |
| Saves (POST to `/_serverFn/`) for each mark on «Fjøset» or in ten minutes, and questions to the database while «Fjøset» or ten minutes is open | 1, and 1 more for each time one that waits is sent again; 0, also with no database to ask |
| Questions to `/_serverFn/` when «Merkinger» is opened, each with one query to the database, and pictures fetched, also with 60 marks | 1, and 1 for each tap on «Prøv igjen»; none when it becomes visible again; 0 pictures |
| What takes a mark back (POST to `/_serverFn/`) | 1 for each tap on «Angre» or its «Prøv igjen», unless one is on its way |
| Questions to `/_serverFn/` when «Varsler» is opened, and for each tap on «Slå på varsler», «Prøv varselet» and «Slå av varsler» | 1 for the limit, and with alerts on 1 save; 1 for the key, 1 save and 1 test; 1; 1 |
| Questions to `/_serverFn/` when «Gården» is opened or taken up again, and when «Hvem er med», «Inviter noen», «PC eller ny telefon» or «Se en natt» is opened | 2, one of them to the database; 1, 1, 0, 0 |
| Saves (POST to `/_serverFn/`) when the app is loaded on a phone with alerts on, on any page | 1 |
| Alerts to each phone for a gap that has passed the limit, and when the pictures are back | 1, 1 |
| Questions to `/_serverFn/` when «Natta» is opened, and the size of the answer | 1, under 20 kB for a day without gaps; under 35 kB with 144 gaps, the most a day can have |
| Questions to `/_serverFn/` when ten minutes are opened from «Natta», for each ten minutes gone on into, for ones that are over gone back into, and on the way back to «Natta» | 1, 1, 0, 0 |
| Questions to `/_serverFn/` while «Natta», or ten minutes opened from it, stays open | 1 when it becomes visible again, and 1 for each tap on «Prøv igjen» |
| Small pictures (`/bilde/<id>`) fetched when «Natta» is opened at 390 × 844 with 17,280 pictures | 24 of 145 |
| Questions to `/_serverFn/` from «Tall for 7 dager» | 1 when opened, 1 when it becomes visible again and 1 for each tap on «Prøv igjen», and only the last one still waits |
| Pictures fetched when ten minutes are opened by their address, for each step on inside them, for the step into the next, and in a drag for each place the finger rests | at most 4 (that one, the next two and the previous one), 1, 2 and 4 |
| Whole downloads of one picture (`/bilde/<id>`) while «Fjøset», «Kameraet», «Koble til kamera» or the last step of «Bruk en PC» is open, and from when «Natta» is opened until it is left, ten minutes included, counted apart. One given up on the way does not count | 1, 1 |
| Requests for a picture that can't be fetched | 1 ahead, 1 each time it is stepped to, and 1 for each tap on «Prøv igjen» |
| axe findings, `serious` or `critical`, in any state | 0 |

## Cleanup

`kill $RECEIVER` in the shell that launched it, then `rm -r "$QA_DIR"`.
