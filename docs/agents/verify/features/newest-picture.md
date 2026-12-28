# Fjøset: the newest picture on the phone

`pocs/fjosopptakeren/src/`: the camera's newest picture, when it came and how old it is.

## Sub-features

- «Fjøset» at `/`, a tab: the newest picture, whole and edge to edge, with its own blurred copy behind the page, and how old it is, «8 sek siden siste bilde», counting by itself. The header says «Kameraet sender».
- From a minute without a picture: «Ser ikke fjøset», «4 min uten bilder», «Siste bilde 02:34», «Grense 10 min», the picture dimmed and tagged «Gammelt bilde, 02:34», and «Sjekk kameraet», which
  opens [«Kameraet»](farm.md). From 10 minutes the header and the number are amber, in the same frame as the words on the strip turn. A time more than 20 hours old has its date.
- The strip of the last eight hours, as on [Natta](natta.md). While no pictures come its words are about the [alert](alerts.md).
- «Får ikke kontakt med Lammevakt.», «Vet ikke», «Sist kontakt 22:02. Ingen varsler kommer fram så lenge det varer.» and «Prøv igjen», 5 seconds after the first question without an answer, or when nothing has
  come of a picture's download for 5 seconds. Never amber. An earlier picture stays, dimmed and tagged at once. The page goes on asking and comes back by itself.
- A new picture takes the old one's place within 15 seconds without a reload, together with its age.
- «Henter siste bilde» until the first picture can be drawn or 5 seconds have gone, and when the phone is taken up again, over the last picture. The time the phone slept does not count as silence.
- On a slow link a download goes on while the page asks, one at a time, for as long as something keeps coming. Until the new picture can be drawn the old one stays, with its own age. If that one is 10
  minutes old or more the page says «Henter siste bilde» over it, since the receiver has a newer one.
- Before the camera has sent anything: a dashed frame with «Ingen bilder ennå», «Kameraet er ikke koblet til.», and «Koble til kameraet», which opens [its page](connect-camera.md).
- [The two marks](marks.md) and the tabs never move between these states, with or without the strip over the marks. With the text at 200 % (195 px) the page scrolls as one column, and only the order holds.
- On a phone on its side (at most 480 px high and at least 560 wide) the picture is to the left, 55 % of the width, and the number, the marks and the buttons to the right, over the tabs in one line.
- On a laptop «denne PC-en» stands for «denne telefonen».

## How to get to it

Launch the receiver as [the guide](../README.md) says, then in the same shell, from the repo root:

```bash
pnpm --dir pocs/fjosopptakeren install --frozen-lockfile && pnpm --dir pocs/fjosopptakeren build
export $(node -e 'const p = crypto.createECDH("prime256v1"), pub = p.generateKeys("base64url")
console.log(`VAPID_PUBLIC_KEY=${pub} VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32), p.getPrivateKey()]).subarray(-32).toString("base64url")}`)')   # made for this run, never a real one
RECEIVER_URL="http://127.0.0.1:$PORT" RECEIVER_KEY="$KEY" FARM_CODE=lam-eksempel DATABASE_URL=memory HOST=127.0.0.1 PORT=$APP_PORT \
  node pocs/fjosopptakeren/.output/server/index.mjs > "$QA_DIR/app-log" 2>&1 & APP=$!
```

It is ready when `curl` of `http://127.0.0.1:14110/` answers 401. Make a link, open it on the phone, write a name and tap «Bli med»:

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" "http://127.0.0.1:$APP_PORT/invitasjon"
```

It works once: [access.md](access.md). Stop the app with `kill -9 $APP`, before the guide's cleanup.
It shows the camera `cam-1`; `CAMERA=cam-2` in front shows another.

## Driving it with Playwright

- The picture is `getByRole('img', { name: /bilde fra fjøset/ })`, «Siste» or «Gammelt» in front, or `.lv-shot img`; the strip is an `img` too. The number is `.lv-num`, the header's state `.lv-chip`, the strip
  over the marks `.lv-foot .lv-slip`. The buttons are the two marks and «Prøv igjen», «Prøver» while it asks; the rest are links. The picture's `src` is a `blob:` address: read its bytes with `fetch` in the page.
- The page asks with a GET to `/_serverFn/` when it is opened, every 5 seconds while `document.hidden` is false, and at once on `visibilitychange`.
  Hold those requests, or the ones to `/bilde/`, with `page.route` to see «Henter siste bilde» for 5 seconds and then
  «Får ikke kontakt med Lammevakt.». `page.route`
  turns the browser's cache off, so count downloads without it, and make the link slow with
  `Network.emulateNetworkConditions`, as `e2e/newest.spec.ts` does.
- Make the newest picture older with the script under «An older picture». The open page shows it at its next question.
- No answer: `pkill -STOP -f "receiver ${QA_DIR:?}"`, and `pkill -CONT -f "receiver ${QA_DIR:?}"` to bring it back.
  A failure that comes at once: `page.route('**/_serverFn/**', (route) => route.abort())`.
- A phone that has slept two hours: replace `Date.now` in `addInitScript`, then in one step move it two hours ahead and
  send `visibilitychange`, as `e2e/newest.spec.ts` does. Hold the questions to stay on «Henter siste bilde».
- A phone with a wrong clock: replace `Date.now` in `addInitScript`, as `e2e/newest.spec.ts` does.
- The key: search every answer the browser gets, and `$QA_DIR/app-log`, for `$KEY`. `/bilde/unknown` answers 502
  and leaves a line in the log.
- Upload a picture a browser can draw. The `jpeg` helper in [receiver.md](receiver.md) makes only the parts of
  one, so the page says «Får ikke kontakt med Lammevakt». Draw one on a canvas and save `toDataURL('image/jpeg')`,
  as `e2e/barn.ts` does, then `curl -T test.jpg --user cam-1:qa-password "ftp://127.0.0.1:$FTP_PORT/"`.
- `pocs/fjosopptakeren/e2e/` does all of this.
- Evidence: screenshots at 390 and 1440 px of each state, 320 with «52 t 8 min», 844 × 390 with a picture, and the requests the page sent.

### An older picture

In the shell that launched the receiver, 4 min 5 s here. With 590 the number turns amber while you look:

```bash
python3 - "$QA_DIR/data/pictures.db" 245 <<'EOF'
import datetime, sqlite3, sys
at = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=int(sys.argv[2]))
with sqlite3.connect(sys.argv[1]) as db:
    db.execute("UPDATE pictures SET received_at = ? WHERE number = (SELECT max(number) FROM pictures)",
               (at.strftime("%Y-%m-%dT%H:%M:%S.000Z"),))
EOF
```

## Gotchas

- Use a phone context, also for `tap()`: `isMobile`, `hasTouch`, 390 × 844.
- The first HTML always says «Henter siste bilde»: the page asks the receiver itself, after it is drawn.
- The age counts from the receiver's clock (its `Date` header, whole seconds), so it can be a second or two off.
- `RECEIVER_URL` or `RECEIVER_KEY` missing or wrong looks the same as no answer. The app's output says which.
- The phone keeps no picture (`no-store`): only the open page holds the one it shows, and «Natta» and its ten minutes hold theirs until «Natta» is left.
- `pnpm test` picks free ports, and uses curl for the upload.
