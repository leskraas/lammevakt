# Natta: the last day, one picture for each ten minutes

`pocs/fjosopptakeren/src/routes/natta.tsx`, at `/natta`.

## Sub-features

- «Se natta» on Fjøset opens it; «Fjøset» at the top goes back.
- «Siste døgn til 06:41», then dates («7. april») and hours («06»), newest first, three pictures across. Each is the
  first in its ten minutes, with its own time under it. Ten minutes without a picture are left out, without a mark.
- Times are Norwegian, and the day is counted from the receiver's clock, whatever the phone is set to.
- A picture is whole in a 3:2 box, with bars when it has another shape. The box is there before the picture.
- The end: «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when nothing came before the day.
- «Henter natta» until the answer comes. «Venter på det første bildet» when the camera has never sent anything.
- Each picture is a link to [its ten minutes](ten-minutes.md).

Not built yet (#18): marked gaps, and saying anything but «Henter natta» without an answer.

## Driving it with Playwright

Launch the receiver and the app as [newest-picture.md](newest-picture.md) says, and open `http://127.0.0.1:14110/natta`.

- What the page knows is `getByRole('status')`: «Henter natta», «Siste døgn til 06:41» or «Venter på det første bildet».
- A picture is `getByRole('img', { name: 'Bilde fra fjøset, 06:40' })` in a `link` named «Bilder fra 06:40»; dates are `h2`, hours `h3`.
- Fill a day in the shell that launched the receiver, with a JPEG a browser can draw. 5 seconds apart is 17,280
  pictures and 144 or 145 small ones, since the day can start inside a ten minutes. Oldest first, as a camera sends them:

```bash
python3 - "$QA_DIR/data" test.jpg 5 <<'EOF'
import datetime, secrets, sqlite3, sys
folder, jpeg, step = sys.argv[1], open(sys.argv[2], "rb").read(), int(sys.argv[3])
now = datetime.datetime.now(datetime.timezone.utc)
with sqlite3.connect(f"{folder}/pictures.db") as db:
    for ago in range(86400 - step, -1, -step):
        id, at = secrets.token_hex(16), now - datetime.timedelta(seconds=ago)
        with open(f"{folder}/pictures/cam-1/{id}.jpg", "xb") as file: file.write(jpeg)
        db.execute("INSERT INTO pictures (camera, id, received_at, camera_file_name) VALUES ('cam-1', ?, ?, '')",
                   (id, at.strftime("%Y-%m-%dT%H:%M:%S.000Z")))
EOF
```

- Evidence: screenshots at 390 and 1440 px of each state, and the size of the one answer from `/_serverFn/`.
- Pictures far from the screen load when they come near it (`loading="lazy"`): scroll before judging an empty box.
- The page asks only when it is opened from Fjøset or loaded, not on the way back from ten minutes. Reload it to see newer pictures.
