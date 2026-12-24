# Koble til kamera: how far the camera has come

`pocs/fjosopptakeren/src/routes/kamera.tsx`, at `/kamera`, from «Fjøset» while it says «Venter på det første bildet», and
from the bottom of «Tall for 7 dager». The status is `src/Live.tsx`, which «Bruk en PC» shows too. «Bruk en PC» at the bottom of it: [pc-way.md](pc-way.md). Launch as [newest-picture.md](newest-picture.md) says, with a receiver that has
just started: a restart forgets logins and refused files, not pictures.

The newest of login, wrong password, refused file and picture decides the heading, `getByRole('status')`. The page follows
within 15 seconds. `login`, `ftp`, `jpeg` and the files are in [receiver.md](receiver.md):

| Do | The heading, with the time | Under the list, in a dashed frame (`.lv-unsaved`) |
| --- | --- | --- |
| nothing | «Kameraet har ikke logget inn ennå» | |
| `login cam-9:x` | the same: a mistyped user name looks like no login | |
| `login cam-1:wrong` | «Feil passord 14:20» | the password was wrong |
| `login cam-1:qa-password` | «Kameraet har logget inn 14:20» | |
| upload `test.txt` | «Fila var ikke et helt bilde 14:20» | not a picture, or only a part of one |
| `PASV` and `STOR a.jpg`, and no data connection for 30 seconds | «Fila kom ikke fram 14:20» | the file did not reach us |
| upload `big.jpg` | «Bildet var for stort 14:20» | over 5 MB |
| upload with the folder moved away | «Bildet ble ikke lagret 14:20» | the fault is ours, not the camera's |
| the 61st upload in a minute, or the 6th at once | «For mange bilder 14:20» | which of the two |
| upload a picture a browser can draw, the camera's first ever | «Første bilde er kommet» and «Kom 14:20:08» | |
| upload another | «Nytt bilde er kommet» | |

- «Let etter kameraet» at the bottom asks for a pass and opens the receiver's page ([camera-page.md](camera-page.md)). When it gets none, it
  says «Får ikke åpnet siden som leter.»: the receiver does not answer, is older, or has no `passive_address`.
- The two rows, `.setup li`, have a ring named «Ikke ennå», «Ferdig», or «Vet ikke» without an answer, and the time of the last one. Neither they nor the
  picture's place ever move, nor «Bruk en PC» at the bottom when a message comes above it.
- A picture from before the page was opened is shown too, under «Siste bilde kom 13:50», and «Gammelt bilde, 13:50» from
  10 minutes. It is never called new.
- «Henter bildet» while a new picture is on its way, with the row already done. After 5 seconds without any of it, or when it
  can't be drawn, «Får ikke hentet bildet» with «Prøv igjen»; what happens after it still takes the heading.
- «Får ikke kontakt med Lammevakt» with «Prøv igjen» after 5 seconds without an answer: stop the receiver as
  newest-picture.md says. It never says then that the camera has not logged in or sent. The time the phone slept does not count.
- How often it asks: the [budgets](../README.md#budgets).
- The account's password: search every answer the browser gets for `qa-password`.
- `pocs/fjosopptakeren/e2e/connect-camera.spec.ts` does all of this but `login cam-9:x`, the upload without a data connection and the two limits.

## Gotchas

- A camera that logs in for each picture makes the heading say «Kameraet har logget inn» while the next one is on its way.
- An app with an older receiver, without `/setup`, says «Får ikke kontakt med Lammevakt» here, and only here.
