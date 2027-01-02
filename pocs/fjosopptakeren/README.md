# Fjøsopptakeren

- **Idea**: the camera the farmer already has sends a picture every 5–15
  seconds by FTP; the farmer sees the latest picture and a timeline, and
  marks «Lam født nå».
- **Job**: 3 (trust the silence), and data for POC 2.
- **Borrows from**: Corlan's FTP pictures.
- **Verdict**: open, 2026-12-22.

## Lammevakt

This app is Lammevakt (#201, ADR 0009). The screens are in `src/screens/` and get what they show as props; the pages in `src/routes/` feed them.

**«Se en natt»** is the example night: eight steps on drawn pictures, with a lamb, two alerts and the clock. Only there does the app see
straining and the water bag, and every step says that a person logs them. It asks the server for nothing, stores nothing and alerts no phone. Those who are in open it from «Gården»
(`/se-en-natt`), a stranger inside `/inn` ([who gets in](#who-gets-in)). It is in `src/example/`, which like `src/screens/` may not import
`api.ts`, a `*.server.ts` file or a route.

```bash
pnpm demo       # the real receiver and app on this machine, with a lamb on the way
pnpm one-file   # dist/lammevakt.html: the journey with a lamb, and the example night, as one file that opens anywhere and asks for nothing
```

**`pnpm demo`** (`demo/demo.ts`) needs uv and curl. It prints a link for each of two people, and a lamb is born when you press Enter. The receiver finds it
in the drawn pictures, the app alerts both, and «Jeg tar den» shows on the other one's page. It also prints a link to the receiver's page, with a stand-in
camera to set up and turn, on this machine's own address on the home network. «Still inn bildet» in the app leads to the same page. The camera, Claude, the push services and the emergency alert are
stand-ins, which the pages say. Nothing leaves the machine. In the one file the lamb is played, not found.

«Skriv eller si det», «Spør» and «Vis meg skjermen» are on in the demo too, with a stand-in that knows the examples, a few words, the numbers to twelve and times such as 03:14, and sees the same button in every photo. Open the camera's page in the browser of person 1, who is let in to the app.

`pnpm demo stille` is the silent test: lamb alerts off, with eight made-up nights behind it and a note on «Natta» to answer. Both have a drawn day behind them, so «Natta» has a film. Both print how to have a limit passed, the model fall silent and no alert get through.

**The clock** (ADR 0013). `src/due.ts` says what is due and when something is due next: a Nortura limit, the next person after 5 minutes without an answer, or noon for the silent
test. After every change `src/alarm.server.ts` gives the receiver the lambings and that one time, and the receiver calls `/klokka` then, and every 30 seconds until all is done. An
alert is a row before it is sent, so what was not sent is on the lambing's page. One server at a time sends. **The silent test** is counted in `src/silentTest.ts`, from the notes, the
marks and the receiver's `/cameras/<camera>/looked`, and shown on «Varsler», «Lam den fant» (`/varsler/lam`).

**Lambings** (#202, under way). The receiver asks the model how many lambs it sees (`receiver/receiver/look.py`, ADR 0012), and tells the app at `/lam`.
Every rule is in `src/lambing.ts`, and `runAction` in `src/actions.server.ts` is the only way to change one. The receiver keeps the lambings under way, so the
pages ask it and not the database. «Fjøset» says so when it can't look (`/leter`). It looks only with `key` and `sees_barn` under `[look]` in its settings, and the app alerts about a lamb only with
`LAMB_ALERTS=yes`. Neither is set as delivered.

## The page

A TanStack Start app in `src/` (ADR 0002). «Fjøset» has the camera's newest picture, when it
came and how old it is by the receiver's clock. While it is open it asks the receiver every 5 seconds. The first answer also has the gaps
of the last eight hours (`src/useBarn.ts`). From a minute without a picture it says that it can't see the barn, from 10 minutes in amber, and
after 5 seconds without an answer that it gets none (`src/status.ts`).

«Måtte hjelpe» and «Lam født nå» at the bottom of «Fjøset» store a mark with one tap (`src/marks.ts`), in Neon through
`src/db.server.ts`. In the ten minutes «Måtte hjelpe» and «Lam født» do the same for exactly the time of the picture shown. The app makes its own tables the first time it stores something, and neither «Fjøset» nor the ten minutes ask the database when they are opened, so that Neon can sleep.
«Angre» in the strip above them takes the last mark back, by its id. A mark that could not be stored waits, is named in that strip on every page,
and is sent again with its own time by «Prøv igjen» or the next mark. It is lost when the app is closed.

«Merkinger», from «Natta», opens the list of them, `/merkinger`, the newest moment first. It asks the database once, when it is opened, and waits first for a mark
or an «Angre» that is on its way. «Fjern» takes a mark away, and the lamb it logged, and «Angre» in the same row puts both back. A mark opens the pictures from ten minutes before it to
ten minutes after, `/merkinger/<id>` (`src/Around.tsx`), however old it is. A step of a lambing has the same page, where «Flytt tida hit» gives it the time of the picture shown.

«Varsler», `/varsler`, turns alerts on for the phone, sends it a test and turns them off (`src/alerts.ts`). A phone that can't get them says why.
A phone with alerts on gets one when no picture has come for the receiver's limit, and one when they are back: the receiver asks at `/varsel`
([below](#alerts)), and `src/alerts.server.ts` writes the words and sends them by web push. `public/sw.js` shows what comes and keeps the last one of each
kind on the phone, so «Fjøset» can say «Varsel sendt 02:44» without asking anybody. «På» holds only while the phone allows alerts and the app last said that
it has the phone; it asks once each time the app is loaded, and when «Varsler» is opened. «Gården» links to the page, and so does «Fjøset» on a phone that gets
none. It needs the key pair under «Put it online», also with `pnpm dev`.

«Natta», `/natta`, says what the night from 22:00 to 06:00 came to (`src/night.ts`): the lambs, the silent notes with «Stemmer» and «Stemmer ikke», and where there were no pictures or nobody looked. It asks the
receiver and the database each by itself, so either is shown without the other. «Se natta på 40 sek» plays the pictures «Alle bildene» has the names of, and those of the lambs; they are
fetched when «Spill av» is tapped.

«Alle bildene», `/natta/bilder`, has the first picture of each ten minutes, newest first, with each gap of more than 10 minutes where it was: four hours at
first and four more for each tap on «Vis fire timer til», up to 24.
A tap on a picture opens every picture from its ten minutes, large and one at a time, at an address in UTC such as
`/natta/2027-04-07T00:20Z`. A slider reaches any of them, and the buttons go on into the ten minutes before and after.
A picture or a list that is slow or does not come says so, with «Prøv igjen».
«Alle bildene» fetches only the pictures near the screen, and asks when it is first shown and when the phone is taken up again.

«Gården», `/garden`, says how the camera, the alerts and who is in stand, with a row to each. It asks the receiver once and the database once,
when it is opened and when the phone is taken up again.

«Tall for 7 dager», from «Kameraet», has the pictures and the largest gap of each day, worked out in `src/numbers.ts`.
How to drive it by hand: `docs/agents/verify/features/numbers.md`.

«Koble til kamera», `/kamera`, says how far the camera has come: its last login, a wrong password, a file we could not use, or
the picture. «Fjøset» has the way there until the first picture comes, and «Kameraet», `/kameraet`, always. It needs a receiver
with `/setup`: update the receiver first. «Let etter kameraet» there opens the receiver's own page, which finds the camera and
sends it our account ([below](#set-up-the-camera-from-the-phone)).

«Bruk en PC» at the bottom of it opens `/kamera/pc`: on a phone the address to type on the PC, and how far the camera has come; with a
mouse the steps of [kameraoppsett.md](kameraoppsett.md) one at a time, for FoscamVMS, with «Kopier» for each value. The words are in
`src/routes/kamera_.pc.tsx`: change both when a step changes. The server name is the host in `RECEIVER_URL`; the rest of the account comes
from the receiver, only when the FTP step opens.

Under a picture that comes while «Koble til kamera» is open, Claude says how many ewes it sees and which side of the pen is outside
the picture (`src/claude.server.ts`). See «Let Claude see the barn».

With the receiver running (below), and its key in `$KEY`:

```bash
pnpm install --frozen-lockfile
RECEIVER_URL=http://127.0.0.1:8080 RECEIVER_KEY="$KEY" pnpm dev   # http://127.0.0.1:4110
```

`DATABASE_URL` is `memory` with `pnpm dev`: a database in the server's memory, gone when it stops. `CAMERA` picks the camera, `cam-1` when it is not set. The key stays on the server.
`FARM_CODE` is the code from before, for phones that are in with it; `pnpm dev` uses the made-up `lam-eksempel` when it is not set.
The page shows the way in first. Make yourself a link:

```bash
curl -X POST -H "Authorization: Bearer $KEY" http://127.0.0.1:4110/invitasjon
```

### Who gets in

Each person has their own access (ADR 0010). An invitation, a link or a QR code from «Hvem er med», lets one person in with a tap and a name, once and
within 24 hours. A PC or a new phone gets in as the same person with a yes from a phone that is in. «Fjern» shuts that person out at the next question.
The first link, and one when every phone is lost, comes from `sudo lammevakt-inviter` on the receiver's machine.

`src/start.ts` puts one check, `src/door.server.ts`, in front of every address, so an address added later is shut too. Open to all are only `/inn` with
its four questions, the files in `public/` and the built scripts and styles. An address the framework can't read, such as `/%E0%A4%A`, gets its short
error before the check. The app's database is the source of who is in, and the receiver keeps a copy of the hashes, so «Fjøset» doesn't wake the database
(`src/access.server.ts`). With neither to ask, a page says that it gets no contact, and nobody is thrown out.

A phone that is in with the farm's code from before stays in, and is asked for a name; when that can't be stored it can see the barn without. Nobody can type the code any more. Without `FARM_CODE` that way is shut.

A page that is open gives way at its next question: a data call that is refused hides the page and loads it again (`src/start.ts`), and that leads on to `/inn`.

### Put it online

For the owner, in this order:

1. **Update the receiver** on its machine: [receiver/deploy/README.md](receiver/deploy/README.md), step 2.
2. **Enter the settings in Vercel**, in a project with `pocs/fjosopptakeren` as its root directory:

   | Setting | Value |
   | --- | --- |
   | `FARM_CODE` | the farm's code from before, only until every phone that is in with it has a name |
   | `RECEIVER_URL` | the receiver's address, `https://fjos.example.no` |
   | `RECEIVER_KEY` | the key from the receiver's settings |
   | `CAMERA` | only when it is not `cam-1` |
   | `DATABASE_URL` | the address of a Neon database that nothing else uses, `postgres://…`. For production only |
   | `FODSELSURET_DATABASE_URL` | the address of Fødselsuret's database, only while its lambings are copied. The app only reads it |
   | `VAPID_PUBLIC_KEY` | the public key of the pair for alerts. Not secret: each phone gets it. For production only |
   | `VAPID_PRIVATE_KEY` | the private key of the same pair. **Secret**: enter it here and nowhere else. For production only |
   | `LAMB_ALERTS` | `yes` turns alerts about new lambs on. Leave it out until the silent test is passed. Limits on a lambing are alerted about without it |
   | `PUSHOVER_TOKEN`, `PUSHOVER_USER` | the emergency alert, which rings every minute until somebody answers ([Pushover](https://pushover.net), about 5 dollars once for each kind of phone). An application's token, and the key of the person or the group it rings. **Secret**. Without both it is off. Then tap «Prøv» beside «Nødvarsel» on «Varsler» |
   | `ANTHROPIC_API_KEY`, `CLAUDE_SEES_BARN` | can wait: see «Let Claude see the barn» |

   Make the pair on your own machine, once, and copy each key into its setting:

   ```bash
   npx web-push@4.0.0 generate-vapid-keys
   ```

   A new pair ends every phone's subscription. Each phone says so the next time the app is loaded, and must then turn alerts on again.

3. **Put the app online**: deploy `main`, and open the link from `sudo lammevakt-inviter` on the receiver's machine.
   On each phone, turn alerts on under «Gården», «Varsler», and see that the test comes. What it says when a setting is wrong:

   | It says | Look at |
   | --- | --- |
   | «Får ikke kontakt med Lammevakt.» on every page | `RECEIVER_URL` or `RECEIVER_KEY`, and `DATABASE_URL`, are missing or wrong. The log says why |
   | «Får ikke kontakt med Lammevakt» on «Fjøset» alone | `CAMERA` is wrong, when it is there from the start. The log says why |
   | «Lam født 03:12 er ikke lagret.» for every mark, and «Får ikke kontakt med Lammevakt» on «Merkinger» | `DATABASE_URL` is missing or wrong. All else works. The log says why, without the address |
   | «Ikke slått på. Får ikke kontakt med Lammevakt.» on «Varsler» | `VAPID_PUBLIC_KEY` or `VAPID_PRIVATE_KEY` is missing or wrong, or they are not from the same pair, or `DATABASE_URL` is wrong. All else works. The log says which, without the keys. When the log says nothing, the phone could not subscribe or could not reach the app |
   | «Varsler kommer ikke ennå.» | the receiver is older than the app, or `app` is missing in its settings: step 1 |
   | «Ikke sendt. Får ikke kontakt med Lammevakt.» on «Varsler» | the log has the push service's host and what it answered. `404` or `410`: the phone is forgotten; open «Varsler» again and send one more |

### Let Claude see the barn

For the owner. Both settings are needed (ADR 0008). Without them «Koble til kamera» shows the picture without the words,
nothing is sent to Claude, and the log says once, after each start, which one is missing.

| Setting | Value |
| --- | --- |
| `ANTHROPIC_API_KEY` | a key from the [Claude Console](https://platform.claude.com/settings/keys), in a workspace of its own **with a spending limit** |
| `CLAUDE_SEES_BARN` | `yes`, only when both you and the farmer have said yes to sending pictures from the farm to Claude |

- **What is sent**: each picture that comes while «Koble til kamera» is open and the phone awake, once for each phone, until the farmer
  taps «Stemmer ikke». Never from «Fjøset» or «Natta». The app stores neither the answer nor the tap.
- **What it costs**: about 0.0005 dollars a question and at most 0.0015, with `claude-haiku-5-5` at 0.10 dollars per million tokens in
  and 0.50 out ([prices](https://platform.claude.com/docs/en/about-claude/pricing) read 2026-12-24). A picture is at most 4,784
  tokens, and the answer with its thinking is cut at 2,000. A camera that sends every 5 seconds makes 720 questions an hour,
  about 0.40 dollars. Estimated, not measured: nobody has asked the real Claude from here yet.
- **When Claude is slow, over 10 seconds, or down**, the picture stands alone and the log says why, also when the spending limit is used up.

### The help: «Skriv eller si det», «Spør» and «Vis meg skjermen»

`ANTHROPIC_API_KEY` alone opens them (ADR 0015). Without it none of the buttons is there, and everything can be done as before.

- **«Skriv eller si det»** is the icon on «Fjøset». Claude fills in a form: what, when, where and how many lambs. `src/words.ts` checks it, and the page then runs the same action as a
  button, asks one question, or says one of our own sentences. It can't end a lambing, turn off an alert or remove anybody.
- **«Spør»** is on every step of connecting the camera, and on «Varsler».
- **What is sent**: what the farmer writes and what time it is, or the photo he takes of a screen, when he taps «Send» or one of the examples. Never a picture from the barn.
  Neither is stored, or in a log. The photo is made smaller on the phone first, which also takes out where it was taken.
- **What comes back**: the name of one of our own answers in `src/help.ts`, or the name of a button in the photo. The app checks it and writes the sentence.
- **What it costs**: at most 200 questions a day for the farm, counted in `help_day` before each is asked: about 0.30 dollars at most.

### On the farmer's phone

Open the link in Safari and say your name there first, then add the page to the home screen: the app there should then be let in already
(not tried on an iPhone yet, #1). If it is not, it shows a number, and Safari on the same phone asks whether to let it in.

### Test it

`pnpm test` drives the receiver, then the page on a phone-sized browser with a real receiver behind it. It needs
uv and curl, and `pnpm exec playwright install chromium` once. How to drive it by hand:
`docs/agents/verify/README.md`, which has a guide for each page.

## The receiver

Our own program in `receiver/`, for a machine that is always on (ADR 0002,
0004). It takes the camera's pictures by FTP, keeps them on its own disk and
answers the app over HTTP. It needs [uv](https://docs.astral.sh/uv/).

Start it:

```bash
cd pocs/fjosopptakeren/receiver
cp settings.example.toml settings.toml   # git ignores the copy
chmod 600 settings.toml
# Fill in the key (openssl rand -hex 32 makes one) and a password per camera.
uv run --frozen python -m receiver settings.toml
```

It is ready when it logs `receiver ready ftp=127.0.0.1:2121
http=127.0.0.1:8080`. With a missing key, a missing password or a wrong account
name it says what to fix and stops.

Put it online: [receiver/deploy/README.md](receiver/deploy/README.md) (for the
owner). Set up the camera at the farm: [kameraoppsett.md](kameraoppsett.md) (in
Norwegian, for the farmer).

Add a camera: one line under `[cameras]` in `settings.toml`, `cam-2 =
"<password>"`, and a restart. The account can only upload. The pictures and
their times are in the `data` folder, and stay there through a restart.

Send a test picture, with the camera's password in `$PASSWORD`:

```bash
curl -T test.jpg --user "cam-1:$PASSWORD" ftp://127.0.0.1:2121/
```

Ask it, with the key from the settings file in `$KEY`:

```bash
curl -H "Authorization: Bearer $KEY" http://127.0.0.1:8080/cameras/cam-1/newest
```

| Answer | Means |
| --- | --- |
| `200 {"camera": "cam-1", "picture": null, "alertMinutes": 10}` | the camera has sent nothing yet; `alertMinutes` is how long without pictures gives an alert, or `null` when none are sent |
| `200 {"camera": "cam-1", "picture": {"id": "…", "receivedAt": "2026-12-22T09:46:20.303Z", "isFirst": false}, "alertMinutes": 10}` | the picture received last, and whether it is the camera's first ever; its bytes are at `/cameras/cam-1/pictures/<id>` |
| `200 {"camera": "cam-1", "now": "…", "before": true, "pictures": [{"id": "…", "receivedAt": "…"}, …], "gaps": [{"from": "…", "to": "…"}, …]}` | from `/cameras/cam-1/day`: the first picture of each ten minutes in the 24 hours up to `now`, the receiver's clock, newest first; `before` says whether any picture came earlier; `gaps` has the times of the last picture before and the first after each stretch of more than 10 minutes without any, newest first, with `"to": null` while it goes on |
| `200 {"camera": "cam-1", "now": "…", "pictures": [{…}, …], "before": {…}, "after": {…}}` | from `/cameras/cam-1/ten-minutes/2027-04-07T00:20Z`, in UTC: every picture in the ten minutes in the order received; `before` and `after` are the pictures on each side, also across a gap, or `null` when there is none, and `before` also when it is from before the last 24 hours |
| `200 {"now": "…", "first": "…", "pictures": [["2026-12-22T09:46:20.303Z", 350000], …]}` | from `/cameras/cam-1/week`: the clock, when the first picture ever came, and the time and bytes of each from the last 8 days, after the last one before them, which has `null` for its bytes |
| `200 {"camera": "cam-1", "ftp": {"port": 2121, "user": "cam-1", "password": "…"}, "loggedInAt": "…", "wrongPasswordAt": "…", "notStored": {"at": "…", "reason": "over 5 MB"}}` | from `/cameras/cam-1/setup`: what the camera needs, and the last time the account logged in, was refused for a wrong password, and sent a file that was not stored, with the log's reason. Each is `null` until it has happened, and again after a restart. A login with a name no account has shows nowhere |
| `200 {"camera": "cam-1", "on": true, "since": "…", "blind": [{"from": "…", "to": "…"}, …]}` | from `/cameras/cam-1/looked`: whether lambs are looked for, since when, and each time over 10 minutes that nothing could be judged since, oldest first, with `"to": null` while it goes on |
| `404 {"error": "unknown address"}` | no such address, or not a real ten minutes |
| `404 {"error": "unknown picture"}` | this camera has no picture with that id |
| `404 {"error": "unknown camera"}` | no account has that name |
| `401 {"error": "key missing or wrong"}` | the same on every address but `/kamera`, `/kamera.js`, `/kamera.css` and `/kamera/pass` |
| `401 {"error": "pass missing or out of time"}` | from `/kamera/pass` |
| `500 {"error": "the pictures can't be read"}` | the disk or the index failed; the log says how |

`POST /cameras/cam-1/pass` with `{"host": "<the receiver's name>", "app": "<the app's address>"}` gives `{"address": "…", "pass": "…"}`,
`400` without both of them, or `409` without a `passive_address`. For 15 minutes, or until a restart, the pass opens `GET /kamera/pass`: the upload account and its logins.

The answer about the newest picture also has `looking`: `{"on": false}`, or with when the last picture that could be judged came, and since when and why nobody can look now.

### Alerts

With `app` under `[alerts]` in its settings the receiver watches for silence (`receiver/receiver/watch.py`): a minute after it starts, and then every
10 seconds. When the last picture is `minutes` old it asks the app at `/varsel`, with the key the two share and only over HTTPS, and asks again
until the app answers that every phone has been told: every 30 seconds for an hour, then every 15 minutes. When pictures are back it asks once more,
with the time of the first one, and gives up after a day or when a new gap begins. What has been told is in its database, so a restart repeats nothing.
A camera that has never sent gives no alert. `alertMinutes` in the answer about the newest picture tells the app the limit, so no page says that
alerts are on when none are sent. With a disk that can't be read the last picture it knew of stands, and the alert comes in time.

| The log says | Look at |
| --- | --- |
| `no alerts are sent: …` at the start | `app` is missing under `[alerts]`. Pictures are taken as before |
| `alert not taken …: the app answered 401` | `RECEIVER_KEY` in the app is not the key in the settings, or the app is older than its alerts |
| `alert not taken …: the app answered 503` | a phone was not reached, or the key pair or the database is wrong. The app's log says which |
| `alert not taken …: the app shows another camera` | `CAMERA` in the app is another one than this account. It is asked again every 15 minutes |
| `the watch can't read the pictures …` | the disk or the index fails. It is said once, until it works again |
| `alert not taken …: the answer is not the app's` | the address belongs to something else |

### Set up the camera from the phone

`/kamera` is a page open to anyone (ADR 0007): the phone in the barn finds the camera, takes its password and shows its picture.
Opened from «Koble til kamera» in the app it also has «Send bilder hit», which **replaces the upload settings the camera has**; we can't put
them back. Without the app, at its own address, it changes nothing. Not tried on an iPhone or a real camera yet.

1. Update the receiver ([receiver/deploy/README.md](receiver/deploy/README.md), step 2), then the app. `install.sh` ends with the page's
   address, `http://<the machine's IP address>/kamera`, for trying only the search and the picture. Never use the host name: over HTTPS the
   page can't reach the camera.
2. In the barn, with the iPhone on the barn's Wi-Fi, tap «Let etter kameraet» in the app, and again on the page that opens. Keep the screen awake. If the
   phone asked for leave to search the network, search once more before you believe «Fant ikke noe kamera».
3. Tap «Send bilder hit» when the camera's picture shows, within 15 minutes of leaving the app.
4. Tap «Kopier svaret» wherever it ended, and send us the text. It never holds the password. Add the iPhone's iOS version, since
   Safari may not tell the right one.

The password goes only to the camera's address on the page, unencrypted. The picture's address, with the password in it, may stay
in the browser's cache until that is cleared (Settings, Safari). It is not in the history. Say no if Safari offers to save the password.

### What it does not store

Each file it does not store leaves one line in the log, which goes to stderr.
Only a second upload started in a login while the first is under way leaves
none, unless the account already has 5 open; the camera hears `550`:

```text
2026-12-22 14:08:44,353 picture not stored camera=cam-1 reason=not a whole JPEG
```

| Reason | Means | The camera hears |
| --- | --- | --- |
| `not a whole JPEG` | another kind of file, or a picture cut off on the way | `226`, so the camera's own test passes; `421` when it was quiet for 1–2 minutes |
| `no data connection` | the camera asked to send a file, and nothing came; from every upload: check `passive_address` and the firewall | `421` when the data connection did not open in 30 seconds |
| `over 5 MB` | more than 5,000,000 bytes; choose a smaller picture in the camera | `552` |
| `more than 60 files in a minute` | the account sent 60 in the last 60 seconds, stored or not; choose a longer interval | `450` |
| `more than 5 uploads at once` | the account has 5 uploads open, and each is kept in memory until it ends; after a lost connection they are given up in 1–2 minutes | `450` |
| `outside its own folder` | the path climbs above the account's top with `..` | `550` |
| `could not be saved` | the disk is full or failing | `452` |

The log never holds a password or the app's key, and a password somebody tried is kept nowhere. The limits are at the top of
`receiver/receiver/ftp.py`.

Check it, from the repo root: `scripts/check-pocs.sh fjosopptakeren`.
