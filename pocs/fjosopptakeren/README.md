# Fjøsopptakeren

- **Idea**: the camera the farmer already has sends a picture every 5–15
  seconds by FTP; the farmer sees the latest picture and a timeline, and
  marks «Lam født nå».
- **Job**: 3 (trust the silence), and data for POC 2.
- **Borrows from**: Corlan's FTP pictures.
- **Verdict**: open, 2026-12-22.

## Lammevakt, the first version

`/inn` is the first version of Lammevakt (#201, ADR 0009): the way from the welcome through a lambing at night, on drawn pictures and an
invented night. It is open without the farm's code, asks the server for nothing and stores nothing. The screens are in `src/screens/`, the
night in `src/example/`; neither may import `api.ts`, a `*.server.ts` file or a route.

```bash
pnpm one-file   # dist/lammevakt.html: the same as one file that opens anywhere and asks for nothing
```

The real pages use the same screens and parts (`src/screens/`, `src/Frame.tsx`, `src/parts.tsx`). «Varsler» and the code page keep the old layout until
#201's next parts, and «Gården» links to «Hvem er med» and «Se en natt», which come with them.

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
or an «Angre» that is on its way.

«Varsler», `/varsler`, turns alerts on for the phone: one tap stores its push subscription in the same database (`src/alerts.ts`).
No alert is sent yet (#20). «Gården» links to it, and so does «Fjøset» on a phone that gets none. It needs the key pair under «Put it online», also with `pnpm dev`.

«Natta», `/natta`, has the first picture of each ten minutes, newest first, with each gap of more than 10 minutes where it was: four hours at
first and four more for each tap on «Vis fire timer til», up to 24.
A tap on a picture opens every picture from its ten minutes, large and one at a time, at an address in UTC such as
`/natta/2027-04-07T00:20Z`. A slider reaches any of them, and the buttons go on into the ten minutes before and after.
A picture or a list that is slow or does not come says so, with «Prøv igjen».
«Natta» fetches only the pictures near the screen, and asks when it is first shown and when the phone is taken up again.

«Tall for 7 dager», from «Natta» and «Kameraet», has the pictures and the largest gap of each day, worked out in `src/numbers.ts`.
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
`FARM_CODE` is the farm's code, 10 to 200 characters; `pnpm dev` uses the made-up `lam-eksempel` when it is not set.

### Who gets in

A phone gets in with the farm's code, typed once. `src/start.ts` puts one check, `src/door.server.ts`, in front of every
address, so an address added later is shut too. Open to all are only the files in `public/` and the built scripts and
styles. An address the framework can't read, such as `/%E0%A4%A`, gets its short error before the check.

The app compares the code, and the receiver counts: the tenth wrong code within 10 minutes makes it refuse every try, the
right code too, for 10 minutes. It is one count for the whole farm, and a restart of the receiver forgets it. A phone already
let in notices nothing. What such a phone keeps is made from the code and the receiver's key, so a stranger can't try codes
past the count, and a new code or a new key logs every phone out. **An older receiver can't count, so with one this app lets nobody new in:** update the receiver first.

A page that is open gives way at its next question: a data call that is refused hides the page and loads it again (`src/start.ts`), and the
code page then stands there with «Koden er byttet. Skriv den nye.». «Fjøset» asks every 5 seconds, «Natta» and
«Tall for 7 dager» when they are opened and when the phone is taken up again. «Merkinger» asks only when it is opened, so one that
is open keeps its list until it is left or loaded again. A new key says the same, though the code is the old one.

### Put it online

For the owner, in this order:

1. **Update the receiver** on its machine: [receiver/deploy/README.md](receiver/deploy/README.md), step 2.
2. **Enter the settings in Vercel**, in a project with `pocs/fjosopptakeren` as its root directory:

   | Setting | Value |
   | --- | --- |
   | `FARM_CODE` | the farm's code, the same as in Fødselsuret's project |
   | `RECEIVER_URL` | the receiver's address, `https://fjos.example.no` |
   | `RECEIVER_KEY` | the key from the receiver's settings |
   | `CAMERA` | only when it is not `cam-1` |
   | `DATABASE_URL` | the address of a Neon database that nothing else uses, `postgres://…`. For production only |
   | `VAPID_PUBLIC_KEY` | the public key of the pair for alerts. Not secret: each phone gets it. For production only |
   | `VAPID_PRIVATE_KEY` | the private key of the same pair. **Secret**: enter it here and nowhere else. For production only |
   | `ANTHROPIC_API_KEY`, `CLAUDE_SEES_BARN` | can wait: see «Let Claude see the barn» |

   Make the pair on your own machine, once, and copy each key into its setting:

   ```bash
   npx web-push@4.0.0 generate-vapid-keys
   ```

   A new pair ends every phone's subscription, so each phone must then turn alerts on again.
   A phone that had them on does not notice yet: «Varsler» still says «Varsler er på», without a button (#20).

3. **Put the app online**: deploy `main`, and type the code. What it says when a setting is wrong:

   | It says | Look at |
   | --- | --- |
   | «Får ikke kontakt. Prøv igjen.» | `FARM_CODE` is missing or too short or long, or `RECEIVER_URL` or `RECEIVER_KEY` is missing or wrong. The log says why |
   | «Feil kode. Prøv igjen.» for the right code | `FARM_CODE` is mistyped. The log says nothing |
   | «Får ikke kontakt med Lammevakt» on «Fjøset», behind the code | `CAMERA` is wrong, when it is there from the start. The log says why |
   | «Lam født 03:12 er ikke lagret.» for every mark, and «Får ikke kontakt med Lammevakt» on «Merkinger» | `DATABASE_URL` is missing or wrong. All else works. The log says why, without the address |
   | «Ikke slått på. Får ikke kontakt med Lammevakt.» on «Varsler» | `VAPID_PUBLIC_KEY` or `VAPID_PRIVATE_KEY` is missing or wrong, or they are not from the same pair, or `DATABASE_URL` is wrong. All else works. The log says which, without the keys. When the log says nothing, the phone could not subscribe or could not reach the app |

The code must be hard to guess: Fødselsuret opens with the same one, and each app allows ten wrong tries per 10 minutes. The app only checks that it has
10 to 200 characters. For a new code, small letters, digits and single hyphens are easy to type on a phone. Change it in
both projects and deploy both: a new code logs every phone out.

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

### On the farmer's phone

Open the page in Safari and type the code there first, then add it to the home screen: the app there should then be let in already
(not tried on an iPhone yet, #1). In the other order he types it twice.

### Test it

`pnpm test` drives the receiver, then the page on a phone-sized browser with a real receiver behind it. It needs
uv and curl, and `pnpm exec playwright install chromium` once. How to drive it by hand:
`docs/agents/verify/features/newest-picture.md`, and `connect-camera.md`, `pc-way.md`, `natta.md`, `ten-minutes.md`, `marks.md` and `alerts.md` beside it.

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
| `200 {"camera": "cam-1", "picture": null}` | the camera has sent nothing yet |
| `200 {"camera": "cam-1", "picture": {"id": "…", "receivedAt": "2026-12-22T09:46:20.303Z", "isFirst": false}}` | the picture received last, and whether it is the camera's first ever; its bytes are at `/cameras/cam-1/pictures/<id>` |
| `200 {"camera": "cam-1", "now": "…", "before": true, "pictures": [{"id": "…", "receivedAt": "…"}, …], "gaps": [{"from": "…", "to": "…"}, …]}` | from `/cameras/cam-1/day`: the first picture of each ten minutes in the 24 hours up to `now`, the receiver's clock, newest first; `before` says whether any picture came earlier; `gaps` has the times of the last picture before and the first after each stretch of more than 10 minutes without any, newest first, with `"to": null` while it goes on |
| `200 {"camera": "cam-1", "now": "…", "pictures": [{…}, …], "before": {…}, "after": {…}}` | from `/cameras/cam-1/ten-minutes/2027-04-07T00:20Z`, in UTC: every picture in the ten minutes in the order received; `before` and `after` are the pictures on each side, also across a gap, or `null` when there is none, and `before` also when it is from before the last 24 hours |
| `200 {"now": "…", "first": "…", "pictures": [["2026-12-22T09:46:20.303Z", 350000], …]}` | from `/cameras/cam-1/week`: the clock, when the first picture ever came, and the time and bytes of each from the last 8 days, after the last one before them, which has `null` for its bytes |
| `200 {"camera": "cam-1", "ftp": {"port": 2121, "user": "cam-1", "password": "…"}, "loggedInAt": "…", "wrongPasswordAt": "…", "notStored": {"at": "…", "reason": "over 5 MB"}}` | from `/cameras/cam-1/setup`: what the camera needs, and the last time the account logged in, was refused for a wrong password, and sent a file that was not stored, with the log's reason. Each is `null` until it has happened, and again after a restart. A login with a name no account has shows nowhere |
| `404 {"error": "unknown address"}` | no such address, or not a real ten minutes |
| `404 {"error": "unknown picture"}` | this camera has no picture with that id |
| `404 {"error": "unknown camera"}` | no account has that name |
| `401 {"error": "key missing or wrong"}` | the same on every address but `/kamera`, `/kamera.js`, `/kamera.css` and `/kamera/pass` |
| `401 {"error": "pass missing or out of time"}` | from `/kamera/pass` |
| `500 {"error": "the pictures can't be read"}` | the disk or the index failed; the log says how |

`POST /cameras/cam-1/pass` with `{"host": "<the receiver's name>", "app": "<the app's address>"}` gives `{"address": "…", "pass": "…"}`,
`400` without both of them, or `409` without a `passive_address`. For 15 minutes, or until a restart, the pass opens `GET /kamera/pass`: the upload account and its logins.

After a try of the farm's code the app sends `POST /code/right` or `POST /code/wrong`, never the code itself:

| Answer | Means |
| --- | --- |
| `200 {"answer": "in", "until": null}` | let the phone in |
| `200 {"answer": "wrong", "until": null}` | it was wrong, and has been counted |
| `200 {"answer": "refused", "until": "2027-04-07T01:22:20.000Z"}` | too many wrong ones: no code is taken before `until` |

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
