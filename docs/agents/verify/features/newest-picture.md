# Fjøset: the newest picture on the phone

`pocs/fjosopptakeren/src/`: the camera's newest picture, when it came and how old it is.

## Sub-features

- The newest picture, whole, and «Kom 03:12:08» in Norwegian time.
- The age, «8 sek siden siste bilde», counting by itself. The header says «Kameraet sender» while it is under 1 minute
  and «Venter» from then on.
- From 10 minutes without a picture: «Ser ikke fjøset», «38 min uten bilder» and «Ingen bilder siden 02:34», in
  amber, with the picture dimmed and tagged «Gammelt bilde, 02:34». Everything turns in the same frame. A time more
  than 20 hours old has its date.
- «Får ikke kontakt med Lammevakt», «Vet ikke», «5 sek uten svar» and «Prøv igjen», 5 seconds after the first question
  without an answer, or when nothing has come of a picture's download for 5 seconds. Never amber. An earlier picture
  stays, with «Bilde 03:08:00, 4 min gammelt», dimmed from 1 minute. More than 20 hours old, it has its date and its age
  in whole hours: «Bilde 28. september 20:08:58, 52 t gammelt». The page goes on asking and comes back by itself.
- A new picture takes the old one's place within 15 seconds without a reload, together with its time and age.
- «Henter siste bilde» until the first picture can be drawn or 5 seconds have gone, and when the phone is taken up
  again, over the last picture, dimmed from 1 minute. The time the phone slept does not count as «uten svar».
- On a slow link a download goes on while the page asks, one at a time, for as long as something keeps coming. Until
  the new picture can be drawn the old one stays, with its own time and age. If that one is 10 minutes old or more the
  page says «Henter siste bilde» over it, since the receiver has a newer one.
- «Se natta» and «Merkinger», side by side 407 px from the top at 390 px, open [Natta](natta.md) and [the marks](marks.md). At
  250 px and narrower «Merkinger» stands below. They and «Tall for 7 dager» stand still with a new picture, an old one (to
  six weeks, in any month) and no answer. Under 390 px they stand 20 px lower than the words of today
  need, since there the longest words take one line more, under 320 px 40, at 276 px and narrower 90, and at 219 px and narrower 110.
- «Tall for 7 dager», right after the room for «Prøv igjen», 571 px from the top at 390 px, opens [the numbers](numbers.md). It is last on
  the page, so a short screen has to scroll to it from under [the two marks](marks.md).
- On a phone on its side (at most 500 px high and at least 560 wide) the picture is as high as the screen, with the rest in a 264 px column on its
  right. «Se natta» and «Merkinger» stand side by side there, and «Prøv igjen» or «Koble til kamera» on a line of its own under them. None of the
  three links moves with an answer or without, for a picture up to 1000 hours old. At 844 × 390 all of it is above [the two marks](marks.md) but «Tall for 7 dager»,
  which is scrolled to. With a home indicator, or lower as with the browser's bars, «Prøv igjen» and «Koble til kamera» are partly or wholly under
  the two marks until the page is scrolled.
- «Venter på det første bildet» before the camera has sent anything. Then, and only then, «Koble til kamera» stands where
  «Prøv igjen» would, and opens [its page](connect-camera.md).

## How to get to it

Launch the receiver as [the guide](../README.md) says, then in the same shell, from the repo root:

```bash
export APP_PORT=14110
pnpm --dir pocs/fjosopptakeren install --frozen-lockfile && pnpm --dir pocs/fjosopptakeren build
RECEIVER_URL="http://127.0.0.1:$PORT" RECEIVER_KEY="$KEY" FARM_CODE=lam-eksempel DATABASE_URL=memory HOST=127.0.0.1 PORT=$APP_PORT \
  node pocs/fjosopptakeren/.output/server/index.mjs > "$QA_DIR/app-log" 2>&1 & APP=$!
```

It is ready when `curl` of `http://127.0.0.1:14110/` answers 401. The page asks for the code first, `lam-eksempel`:
[farm-code.md](farm-code.md). Stop it with `kill $APP`, before the guide's cleanup.
It shows the camera `cam-1`; `CAMERA=cam-2` in front shows another.

## Driving it with Playwright

- The picture is `getByRole('img', { name: /bilde fra fjøset/ })`, «Siste» or «Gammelt» in front, the sentence under it an `h2`. With a
  picture the age stands there instead, `.lv-num`. The header's state is `getByRole('status').first()`; the last one is the bar over the marks. The buttons are the two marks and
  «Prøv igjen», «Prøver» while it asks: «Se natta», «Merkinger», «Koble til kamera» and «Tall for 7 dager» are links. The picture's `src` is a `blob:` address: read its bytes with `fetch` in the page.
- The page asks with a GET to `/_serverFn/` when it is opened, every 5 seconds while `document.hidden` is false, and at once on `visibilitychange`.
  Hold those requests, or the ones to `/bilde/`, with `page.route` to see «Henter siste bilde» for 5 seconds and then
  «Får ikke kontakt med Lammevakt». `page.route`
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

In the shell that launched the receiver, 4 min 5 s here. With 590 the page turns to «Ser ikke fjøset» while you look:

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
