# Fjøset: the newest picture on the phone

`pocs/fjosopptakeren/src/`: the camera's newest picture, when it came and how old it is.

## Sub-features

- The newest picture, whole, and «Kom 03:12:08» in Norwegian time.
- The age, «8 sek siden siste bilde», counting by itself. The header says «Kameraet sender» while it is under 1 minute
  and «Venter» from then on. At 10 minutes and more nothing else changes yet.
- A new picture takes the old one's place within 15 seconds without a reload, together with its time and age.
- «Henter siste bilde» until the first picture can be drawn, and as long as the receiver does not answer. After 12
  seconds without an answer it says so again: the last picture stays, its time and age go.
- On a slow link a download goes on while the page asks, for up to 60 seconds, one at a time. Until the new picture
  can be drawn the old one stays, with its own time and age.
- «Venter på det første bildet» before the camera has sent anything.

## How to get to it

Launch the receiver as [the guide](../README.md) says, then in the same shell, from the repo root:

```bash
export APP_PORT=14110
pnpm --dir pocs/fjosopptakeren install --frozen-lockfile && pnpm --dir pocs/fjosopptakeren build
RECEIVER_URL="http://127.0.0.1:$PORT" RECEIVER_KEY="$KEY" HOST=127.0.0.1 PORT=$APP_PORT \
  node pocs/fjosopptakeren/.output/server/index.mjs > "$QA_DIR/app-log" 2>&1 & APP=$!
```

It is ready when `http://127.0.0.1:14110/` answers 200. Stop it with `kill $APP`, before the guide's cleanup.
It shows the camera `cam-1`; `CAMERA=cam-2` in front shows another.

## Driving it with Playwright

- The picture is `getByRole('img', { name: /^Siste bilde fra fjøset/ })`, the sentence under it an `h2`. With a
  picture the age stands there instead, `.lv-num`. The header's state is `getByRole('status')`.
- The page asks with a GET to `/_serverFn/` when it is opened, every 5 seconds, and at once on `visibilitychange`.
  Hold those requests, or the ones to `/bilde/`, with `page.route` to stay on «Henter siste bilde». `page.route`
  turns the browser's cache off, so count downloads without it, and make the link slow with
  `Network.emulateNetworkConditions`, as `e2e/newest.spec.ts` does.
- Make the newest picture older with the script under «An older picture». The open page shows it at its next question.
- A phone with a wrong clock: replace `Date.now` in `addInitScript`, as `e2e/newest.spec.ts` does.
- The key: search every answer the browser gets, and `$QA_DIR/app-log`, for `$KEY`. `/bilde/unknown` answers 502
  and leaves a line in the log.
- Upload a picture a browser can draw. The `jpeg` helper in [receiver.md](receiver.md) makes only the parts of
  one, which leaves the page on «Henter siste bilde». Draw one on a canvas and save `toDataURL('image/jpeg')`,
  as `e2e/barn.ts` does, then `curl -T test.jpg --user cam-1:qa-password "ftp://127.0.0.1:$FTP_PORT/"`.
- `pocs/fjosopptakeren/e2e/` does all of this.
- Evidence: screenshots at 390 and 1440 px of each state, 844 × 390 with a picture, and the requests the page sent.

### An older picture

In the shell that launched the receiver, 4 min 5 s here:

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

- Use a phone context: `isMobile`, `hasTouch`, 390 × 844.
- The first HTML always says «Henter siste bilde»: the page asks the receiver itself, after it is drawn.
- The age counts from the receiver's clock (its `Date` header, whole seconds), so it can be a second or two off.
- `RECEIVER_URL` or `RECEIVER_KEY` missing or wrong looks the same as no answer: «Henter siste bilde». The app's output says which.
- There is no access code yet: whoever reaches the app sees the picture. Keep it on `127.0.0.1`.
- `pnpm test` picks free ports, and uses curl for the upload.
