# Natta: the last day, one picture for each ten minutes

`pocs/fjosopptakeren/src/routes/natta.tsx`, at `/natta`, a tab.

## Sub-features

- The date in the header, then the strip of the last eight hours: «Ingen hull over 10 min», «Hull 23:41–00:18», «Hull fra 06:03» while one goes on, with the date
  when it began over 20 hours ago, or «3 hull over 10 min». One of the 48 strokes for each ten minutes: a stroke with pictures, a small dot in a gap and before the camera's first
  picture ever, an open amber frame while a gap goes on, a tall white stroke for a mark made on this visit.
- Under it small pictures, newest first, three across: the first in each ten minutes, whole in a 16:9 box, with its own time under. Four hours at first, and four more for each tap on
  «Vis fire timer til», up to 24. A new date has its heading, «6. april».
- Each gap over 10 minutes, counted from every picture, is a dashed row where it was: «37 min uten bilder, 23:41–00:18». One from before the day has its date and whole length:
  «5. april 22:10–09:55». One going on now is on top in amber: «06:03–nå».
- Times are Norwegian, and the day is counted from the receiver's clock, whatever the phone is set to.
- The end, when all 24 hours are shown: «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when nothing came before the day.
- A small picture is fetched when it is less than 300 px from what is seen. One that can't be fetched is a dashed box of the same size with its time. After a new day has come, or on the
  way back from ten minutes, it is tried again when it is near.
- «Henter natta» until the answer comes, with the strip, the boxes and the times in their places, and nothing moves when the pictures come. After 5 seconds without one, or at once when the question fails:
  «Får ikke kontakt med Lammevakt.» and «Prøv igjen». Never amber. When the day then comes the focus is on the heading, or on the picture that was opened when the farmer came from its ten minutes.
- When the phone is taken up again the page asks once and shows the new day, also when one of its ten minutes is open then. Without an answer the old day stays. It never asks while the farmer
  looks. On the way back to a newer day the opened picture stands where it stood when it was tapped. Has it left the day, the focus is on «Natta».
- «Ingen bilder ennå» when the camera has never sent anything.
- Last on the page, in every state, the ways to [«Merkinger»](marks.md) and [«Tall for 7 dager»](numbers.md).
- Each picture is a link to [its ten minutes](ten-minutes.md).

## Driving it with Playwright

Launch the receiver and the app as [newest-picture.md](newest-picture.md) says, and open `http://127.0.0.1:14110/natta`.

- A picture is `getByRole('img', { name: 'Bilde fra fjøset, 06:40' })` in a `link` named «Bilder fra 06:40»; dates are `h2`.
- A gap is a `listitem` with «uten bilder». The strip is `getByRole('img', { name: /^Bilder de siste åtte timene/ })`, and its strokes are `.lv-strokes g > *`.
- What scrolls is `.lv-main-part`, not the window; with the text at 200 % it is `.lv-page`.
- Fill a day in the shell that launched the receiver, with a JPEG a browser can draw. 5 seconds apart is 17,280
  pictures and 144 or 145 small ones when all is shown, since the day can start inside a ten minutes. Oldest first, as a camera sends them.
  Each `38-0` or `200-163` after the 5 is a gap, from and to so many minutes ago:

```bash
python3 - "$QA_DIR/data" test.jpg 5 <<'EOF'
import datetime, secrets, sqlite3, sys
folder, jpeg, step = sys.argv[1], open(sys.argv[2], "rb").read(), int(sys.argv[3])
gaps = [[int(ago) * 60 for ago in gap.split("-")] for gap in sys.argv[4:]]
now = datetime.datetime.now(datetime.timezone.utc)
with sqlite3.connect(f"{folder}/pictures.db") as db:
    for ago in range(86400 - step, -1, -step):
        if any(began > ago >= ended for began, ended in gaps): continue
        id, at = secrets.token_hex(16), now - datetime.timedelta(seconds=ago)
        with open(f"{folder}/pictures/cam-1/{id}.jpg", "xb") as file: file.write(jpeg)
        db.execute("INSERT INTO pictures (camera, id, received_at, camera_file_name) VALUES ('cam-1', ?, ?, '')",
                   (id, at.strftime("%Y-%m-%dT%H:%M:%S.000Z")))
EOF
```

- Evidence: screenshots at 390 and 1440 px of each state, and the size of the one answer from `/_serverFn/`.
- Pictures far from the screen are an empty box and no `img` until they come near it: scroll before judging one.
- Pictures that can't be fetched: `page.route('**/bilde/**', (route) => route.fulfill({ status: 502 }))`. The boxes are `.lv-missing`.
- No answer: stop the receiver, as [newest-picture.md](newest-picture.md) says.
- Taking the phone up again: send `visibilitychange` to `document`, as `takeUp` in `e2e/barn.ts` does. Else reload to
  see newer pictures: the way back from ten minutes does not ask.
- Open `/natta` directly when counting questions: Fjøset asks too, every 5 seconds until it is left.
