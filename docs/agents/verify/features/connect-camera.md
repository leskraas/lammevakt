# Koble til kamera: how far the camera has come

`pocs/fjosopptakeren/src/routes/kamera.tsx`, at `/kamera`, from «Fjøset» before the first picture, and
from [«Kameraet»](farm.md) always. The status is `src/Live.tsx`, which «Bruk en PC» shows too. «Bruk en PC» at the bottom of it: [pc-way.md](pc-way.md). Launch as [newest-picture.md](newest-picture.md) says, with a receiver that has
just started: a restart forgets logins and refused files, not pictures.

The newest of login, wrong password, refused file and picture decides the words on top, `.lv-far [role=status]`. The page follows
within 15 seconds. `login`, `ftp`, `jpeg` and the files are in [receiver.md](receiver.md):

| Do | The words, with the time | Under the rows, in a dashed frame (`.lv-later`) |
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
- The two rows, `.lv-rows li`, have a ring named «Ikke ennå», «Ferdig», or «Vet ikke» without an answer, and the time of the last one. Neither they nor the
  picture's place move at 320 and 390 px, nor the buttons at the bottom at any size. A 4:3 picture is higher than the place that waits for it, so there the rows move once.
- On a laptop's low window (900 px wide or more, 481 to 700 high) the picture is to the left and the words to the right.
- A picture from before the page was opened is shown too, under «Siste bilde kom 13:50.», and «Gammelt bilde, 13:50» from
  a minute. It is never called new.
- «Henter bildet» while a new picture is on its way, with the row already done. After 5 seconds without any of it, or when it
  can't be drawn, «Får ikke hentet bildet» with «Prøv igjen»; what happens after it still takes the heading.
- «Får ikke kontakt med Lammevakt» with «Prøv igjen» after 5 seconds without an answer: stop the receiver as
  newest-picture.md says. It never says then that the camera has not logged in or sent. The time the phone slept does not count.
- «Ferdig» comes with the first picture after the page was opened, and goes to «Fjøset». It is then the only light button: «Let etter kameraet»
  turns ordinary. It comes above the two others, which stand still.
- How often it asks: the [budgets](../README.md#budgets).
- The account's password: search every answer the browser gets for `qa-password`.
- `pocs/fjosopptakeren/e2e/connect-camera.spec.ts` does all of this but `login cam-9:x`, the upload without a data connection and the two limits.

## What Claude sees

Only at `/kamera`: the same status in «Bruk en PC» has no words, no «Ferdig» and no question to Claude.

Never with a real key: it costs the owner money. Run a stand-in for the API, and start the app with it in front:
`ANTHROPIC_API_KEY=made-up CLAUDE_SEES_BARN=yes CLAUDE_STAND_IN=http://127.0.0.1:18099`

```bash
cat > "$QA_DIR/claude.mjs" <<'EOS'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
createServer(async (question, reply) => {
  for await (const _ of question);
  console.log('asked')
  const { wait = 0, status = 200, ...sight } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  await new Promise((done) => setTimeout(done, wait))
  reply.writeHead(status).end(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(sight) }] }))
}).listen(18099, '127.0.0.1')
EOS
echo '{"ewes": 4, "outside": "right"}' > "$QA_DIR/sight.json"
node "$QA_DIR/claude.mjs" "$QA_DIR/sight.json" > "$QA_DIR/claude-log" & CLAUDE=$!
```

Stop it with `kill $CLAUDE`. `$QA_DIR/claude-log` has one line for each question. Write the next answer to `sight.json`, then upload a picture. The words are `#sees`:

| `sight.json` | The words |
| --- | --- |
| `{"ewes": 4, "outside": "right"}` | «Ser etter dyr» until the answer is here, then «Jeg ser fire søyer» and «Høyre side av bingen ser ut til å være utenfor bildet» |
| `"outside"`: `left`, `near`, `far` | «Venstre side», «Den nærmeste delen», «Den fjerneste delen» |
| `"outside"`: `none`, `unsure` | only the first sentence |
| `"ewes"`: 1, 13 | «én søye», «13 søyer»: digits from 13 |
| `"ewes": 0` | «Jeg ser ingen søyer i dette bildet» |
| `"ewes": "unsure"` | only «Jeg er usikker på hva jeg ser», without «Stemmer ikke» |
| `"wait": 12000` added | «Ser etter dyr» for 10 seconds, then nothing |
| `"status": 529` added, or `"ewes": "many"` | nothing, and no error on the page. The app's log says why |

- When a newer picture comes, the words and «Stemmer ikke» stay until its answer is here. With `"wait": 7000` and a picture every 5 seconds
  there are words from the first answer on. An answer about an older picture never replaces a newer one, and words from more than 30 seconds
  before the picture on the screen are gone when it shows.
- Under «Gammelt bilde» there are no words, and no «Stemmer ikke».
- «Stemmer ikke» gives «Se selv: Er hele bingen i bildet?». It stays there, and no later picture is asked about, until the page is opened again.
- A picture from before the page was opened gets no words. Neither the rows nor the buttons at the bottom move.
- Without one of the two settings: no words at any time, no line in `claude-log`, and the app's log names the setting, once after each start.
- `pocs/fjosopptakeren/e2e/sight.spec.ts` does all of this but `left` and `far`.

## Gotchas

- A camera that logs in for each picture makes the heading say «Kameraet har logget inn» while the next one is on its way.
- An app with an older receiver, without `/setup`, says «Får ikke kontakt med Lammevakt» here, and only here.
