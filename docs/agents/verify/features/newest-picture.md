# Fjøset: the newest picture on the phone

`pocs/fjosopptakeren/src/`: the camera's newest picture, when it came and how old it is.

## Sub-features

- The newest picture, whole, over a soft copy of itself. The page's name and the state stand on top: «Kameraet sender» while the
  picture is under 1 minute old.
- The age, «8 sek siden siste bilde», counting by itself by the receiver's clock.
- From 1 minute without a picture: «Ser ikke fjøset», «4 min uten bilder», «Siste bilde 03:08» and «Grense 10 min» (the minutes the receiver's settings say), with the
  picture dimmed and tagged «Gammelt bilde, 03:08», and «Sjekk kameraet», which opens «Kameraet». From the limit the state and the
  number turn amber in the same frame. A time more than 20 hours old has its date.
- «Får ikke kontakt med Lammevakt.», «Vet ikke» and «Prøv igjen», 5 seconds after the first question without an answer, or when nothing
  has come of a picture's download for 5 seconds. Never amber. An earlier picture stays, dimmed, with its time; without one
  there is a dashed frame. The page goes on asking and comes back by itself.
- A new picture takes the old one's place within 15 seconds without a reload, together with its age.
- «Henter siste bilde» until the first picture can be drawn or 5 seconds have gone, and when the phone is taken up
  again, over the last picture. The time the phone slept does not count as without an answer.
- On a slow link a download goes on while the page asks, one at a time, for as long as something keeps coming. Until
  the new picture can be drawn the old one stays, with its own age.
- The strip: one stroke for each ten minutes of the last eight hours, with «Ingen hull over 10 min», «Hull 02:33–02:46» or «2 hull over 10 min».
  A gap going on is an open frame, a mark a tall stroke. Only marks made on this phone since the app was opened are in it. While no pictures come
  its words are about the alert instead: [alerts.md](alerts.md).
- The marks and the tabs «Fjøset», «Natta» and «Gården» never move: not with a new picture, an old one (to six weeks) or no answer. The picture,
  the number and the strip have their places before anything has come, in the last picture's shape (kept on the phone).
  Only the first picture ever on a phone, from a camera that is not 16:9, moves what is below it.
- On a phone on its side (at most 480 px high and at least 560 wide) the picture is on the left, and the rest in a column on its right, which scrolls when it is low.
- «Kameraet er ikke koblet til.», «Ingen bilder ennå» in a dashed frame and «Koble til kameraet» before the camera has sent anything. It opens
  [its page](connect-camera.md).

«Kameraet» (`/kameraet`, from «Gården») says the same about the same picture, by the same clock: «Siste bilde», «For 8 sek siden», and the way to
[the numbers](numbers.md). When no pictures come it says «Ingen bilder siden 14:20.» with the two things to look at in the barn. «Koble til på nytt» opens `/kamera`.

## How to get to it

Launch the receiver as [the guide](../README.md) says, then in the same shell, from the repo root:

```bash
export APP_PORT=14110
pnpm --dir pocs/fjosopptakeren install --frozen-lockfile && pnpm --dir pocs/fjosopptakeren build
RECEIVER_URL="http://127.0.0.1:$PORT" RECEIVER_KEY="$KEY" FARM_CODE=lam-eksempel DATABASE_URL=memory HOST=127.0.0.1 PORT=$APP_PORT \
  node pocs/fjosopptakeren/.output/server/index.mjs > "$QA_DIR/app-log" 2>&1 & APP=$!
```

It is ready when `curl` of `http://127.0.0.1:14110/` answers 401. The first way in:
[access.md](access.md). Stop it with `kill $APP`, before the guide's cleanup.
It shows the camera `cam-1`; `CAMERA=cam-2` in front shows another.

## Driving it with Playwright

- The picture is `getByRole('img', { name: /bilde fra fjøset/ })`, «Siste» or «Gammelt» in front. The age is `.lv-num`, the time of an old one
  `.lv-facts`, no contact an `h2`. The state is `.lv-chip`, the strip `.lv-strip`. The picture's `src` is a `blob:` address: read its bytes with `fetch` in the page.
  «Prøv igjen» says «Prøver» while it asks.
- `getByRole('main').getByRole('status')` is what the page says. A hidden `status` after it, on every page, says what became of a mark.
- The page asks with a GET to `/_serverFn/` when it is opened, every 5 seconds while `document.hidden` is false, and at once on `visibilitychange`.
  Hold those requests, or the ones to `/bilde/`, with `page.route` to see «Henter siste bilde» for 5 seconds and then
  «Får ikke kontakt med Lammevakt.» `page.route`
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
  one, so the page says «Får ikke kontakt med Lammevakt.» Draw one on a canvas and save `toDataURL('image/jpeg')`,
  as `e2e/barn.ts` does, then `curl -T test.jpg --user cam-1:qa-password "ftp://127.0.0.1:$FTP_PORT/"`.
- `pocs/fjosopptakeren/e2e/` does all of this.
- Evidence: screenshots at 195, 320, 390 and 1440 px and at 844 × 390 of each state, one with «52 t 8 min», and the requests the page sent.

### An older picture

In the shell that launched the receiver, 4 min 5 s here. With 590 the page turns amber while you look:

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
