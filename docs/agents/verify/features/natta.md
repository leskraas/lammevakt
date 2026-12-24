# Natta: the last day, one picture for each ten minutes

`pocs/fjosopptakeren/src/routes/natta.tsx`, at `/natta`.

## Sub-features

- «Se natta» on Fjøset opens it; «Fjøset» at the top goes back.
- «Siste døgn til 06:41», then dates («7. april») and hours («06»), newest first, three pictures across. Each is the
  first in its ten minutes, with its own time under it. Ten minutes without a picture are left out.
- Each gap over 10 minutes, counted from every picture and not only the small ones, is a dashed row
  under the first picture after it, «37 min uten bilder» and «23:41–00:18». Its hour says «1 hull». A gap from before
  the day has its date and its whole length: «5. april 22:10–09:55». One going on now is on top in amber: «06:03–nå».
- Beside «Siste døgn til 06:41»: «2 hull over 10 min» or «Ingen hull over 10 min». Under it a line over the 24 hours:
  filled where pictures came, dashed in a gap and before the camera's first picture ever, an amber frame for a gap
  going on now. It can't be tapped.
- Times are Norwegian, and the day is counted from the receiver's clock, whatever the phone is set to.
- A picture is whole in a 3:2 box, with bars when it has another shape. The box is there before the picture.
- The end: «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when nothing came before the day.
- A small picture is fetched when it is less than 300 px from the screen, 23 of 145 on opening at 390 × 844. One that
  can't be fetched is a dashed box of the same size with its time. After a new day has come, or on the way back from ten
  minutes, it is tried again when it is near the screen.
- «Henter natta» until the answer comes. After 5 seconds without one, or at once when the question fails:
  «Får ikke kontakt med Lammevakt» and «Prøv igjen», «Prøver» while it asks. Never amber. When the day then comes the
  focus is on the heading «Natta», or on the picture that was opened when the farmer came from its ten minutes.
- When the phone is taken up again the page asks once and shows the new day, «til 07:12», with its count, line and gaps,
  also when one of its ten minutes is open then. Without an answer the old day stays, all of it, with its old «til …» and
  nothing else said. It never asks while the farmer looks, so «nå» in a gap is as old as «til …». On the way back to a
  newer day the opened picture stands where it stood when it was tapped. Has it left the day, the focus is on «Natta».
- «Venter på det første bildet» when the camera has never sent anything.
- Each picture is a link to [its ten minutes](ten-minutes.md).


## Driving it with Playwright

Launch the receiver and the app as [newest-picture.md](newest-picture.md) says, and open `http://127.0.0.1:14110/natta`.

- What the page knows is `getByRole('status')`: «Henter natta», «Får ikke kontakt med Lammevakt», «Siste døgn til 06:41 2 hull over 10 min» or «Venter på det første bildet».
- A picture is `getByRole('img', { name: 'Bilde fra fjøset, 06:40' })` in a `link` named «Bilder fra 06:40»; dates are `h2`, hours `h3`.
- A gap is a `listitem` with «uten bilder». The line is `getByRole('img', { name: 'Siste døgn: 2 hull over 10 min' })`.
- Fill a day in the shell that launched the receiver, with a JPEG a browser can draw. 5 seconds apart is 17,280
  pictures and 144 or 145 small ones, since the day can start inside a ten minutes. Oldest first, as a camera sends them.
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
