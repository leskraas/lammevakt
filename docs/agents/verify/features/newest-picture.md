# Fjøset: the newest picture on the phone

`pocs/fjosopptakeren/src/`: the camera's newest picture, and when it came.

## Sub-features

- The newest picture, whole, and «Kom 03:12:08» in Norwegian time.
- «Henter siste bilde» until the picture can be drawn, and as long as the receiver does not answer or the picture
  does not come.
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
  picture there is no sentence, and its row stands empty.
- The page asks once, when it is opened, with a GET to `/_serverFn/`: reload to see a newer picture. Hold that
  request, or the one to `/bilde/`, with `page.route` to stay on «Henter siste bilde».
- The key: search every answer the browser gets, and `$QA_DIR/app-log`, for `$KEY`. `/bilde/unknown` answers 502
  and leaves a line in the log.
- Upload a picture a browser can draw. The `jpeg` helper in [receiver.md](receiver.md) makes only the parts of
  one, which leaves the page on «Henter siste bilde». Draw one on a canvas and save `toDataURL('image/jpeg')`,
  as `e2e/barn.ts` does, then `curl -T test.jpg --user cam-1:qa-password "ftp://127.0.0.1:$FTP_PORT/"`.
- `pocs/fjosopptakeren/e2e/` does all of this.
- Evidence: screenshots at 390 and 1440 px of each state.

## Gotchas

- Use a phone context: `isMobile`, `hasTouch`, 390 × 844.
- The first HTML always says «Henter siste bilde»: the page asks the receiver itself, after it is drawn.
- `RECEIVER_URL` or `RECEIVER_KEY` missing or wrong looks the same as no answer: «Henter siste bilde». The app's output says which.
- There is no access code yet: whoever reaches the app sees the picture. Keep it on `127.0.0.1`.
- `pnpm test` picks free ports, and uses curl for the upload.
