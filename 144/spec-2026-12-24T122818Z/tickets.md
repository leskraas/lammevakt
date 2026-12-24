# The eight tickets of #144

# 1. Fjøsopptakeren: «Koble til kamera» 1: a trial page that finds the camera from the phone and shows its picture

Waits for: nothing

## Problem

Whether a farmer can set up his camera from his phone rests on two things nobody knows: whether Safari on an iPhone lets a page search the barn's network, and whether the camera answers it. Until that is tried in a barn, everything built on it is a guess.

First of eight tickets cut from #144: a trial page small enough to run in ten minutes. It changes nothing on the camera.

## Acceptance criteria

- [ ] `/kamera` on the receiver opens over plain HTTP without the farm's code. «Let etter kameraet» finds a stand-in camera on port 88 without an address being typed, and says its address and how long the search took.
- [ ] When none is found within 60 seconds, the page says «Fant ikke noe kamera», and the farmer can type the number at «Ruter» in the iPhone's Wi-Fi settings, or the camera's own address with or without a port, and try again.
- [ ] With the right password the camera's picture shows on the page. With a wrong one it says «Ingen bilde. Feil passord, eller kameraet svarer ikke på dette.» Each tap asks the camera once.
- [ ] «Kopier svaret» gives a short text with the phone's browser version, the time the search took, the camera's address and whether a picture came. It never holds the password.
- [ ] **Quality:** Security: the password is only in requests to the address the farmer sees on the page. It is in no request to the receiver, no address that is opened, no storage in the browser and no log, and the page loads nothing from anyone else. The page says that it and the camera are without encryption.

## Scope

- **The page**: plain HTML, one script and one style in the receiver's folder, no framework, no build and no third-party script. The receiver answers these files without its key; every other address is as shut as today. `no-store`, `Referrer-Policy: no-referrer` and a `Content-Security-Policy` that allows scripts only from itself, with pictures and connections to `http:` for the camera.
- **Its address**: `http://<the receiver's IP address>/kamera`. Not the host name: Safari may turn that into HTTPS, where the receiver answers 401, while WebKit leaves IP addresses alone. Caddy lets through only this page's addresses on plain HTTP; the rest of port 80 goes on to HTTPS as now. `install.sh` already knows the address, and `try-in-container.sh` checks both.
- **The search**: the page can't learn the phone's own address, so it tries the networks home and 4G routers use, the most common first: 192.168.1, .0, .8, .10, .100 and .2, then 10.0.0. `fetch` with `no-cors` to port 88 succeeds when something answers and fails when nothing does. Answers can't be read ([probe](https://github.com/leskraas/lammevakt/tree/agent-evidence/144)). A phone waits longer than a test does for an address nobody has, so give up on each after a short time and stop at 60 seconds.
- **More than one answers**: list them, and the farmer picks one. The password goes only to the one picked, never to all.
- **The password**: `snapPicture2` in an `<img>`, `http://<address>:88/cgi-bin/CGIProxy.fcgi?cmd=snapPicture2&usr=…&pwd=…`, percent-encoded. The user name is `admin` unless the farmer opens «Annet brukernavn». Say in the README what is left on the phone: the picture's address, with the password in it, may stay in the browser's cache until it is cleared; it is not in the history.
- **The stand-in camera**: a small server for the tests and for QA, in `e2e/`. It answers `snapPicture2` with a generated picture, or with the CGI guide's XML and `-2` for a wrong password. Tickets 5 and 6 add commands to it.
- **ADR 0007**: the camera is set up from a plain-HTTP page on the receiver, open to anyone and with nothing of the farm's in it, and why (a page on HTTPS may not call `http://192.168.x.x`; ADR 0003 holds, since it is the phone in the barn that calls the camera, with Foscam's own documented commands). ADR 0006's «every address is shut» goes on holding for the app.
- **Docs**: a page in the verify guide, and in the README how the owner opens the trial.

About 380 changed lines. If it grows past 400, «Kopier svaret» moves to ticket 5.

**Out of scope:** `getFtpConfig` (its answer can't be read, see #144); any command that changes the camera; a link from the app (ticket 5); the run in the barn, which is the owner's and the farmer's.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), steps 2 and 3; approving #144 approves it as the look. Copy tokens and `lv-` parts from `docs/design/`. Where the sketch differs from these points or the design system, they win.

- **M1. One thing at a time.** One column, at most 600 px, 16 px side margin, ground `bg`. A heading (`lv-h1`), one sentence in `muted`, the step, and the buttons at the bottom of the screen: one light (`lv-main`), any other `lv-bare`.
- **M2. Search.** «Leter i fjøset», then «Fant kameraet» with its address. Three quiet rings in `track` around the phone, and the camera's dot when it is found. The sweep in the sketch goes: nothing moves but a press.
- **M3. Password.** «Passordet til kameraet», «Det samme som i Foscam-appen.», one `lv-field` of the password kind, and under it «Passordet sendes bare til kameraet. Siden og kameraet er uten kryptering.» The light button is «Vis bilde».
- **M4. Picture.** `lv-shot`, never cropped, edge to edge.
- **M5. Stops** use words and the dashed frame, never amber: amber is only for a limit passed.
- Holds at 195, 320 and 390 px without sideways scrolling, targets at least 48 px, no `serious` or `critical` from axe.

<details><summary>Original input</summary>

Ticket 1 of 8, cut from #144. The original text is kept there.

</details>


---

# 2. Fjøsopptakeren: «Koble til kamera» 2: the receiver says how far the camera has come

Waits for: nothing

## Problem

When a farmer has typed our values into his camera, nobody can say whether it worked. The receiver sees the camera log in, sees a wrong password and sees a file it can't use, but it only writes some of it in a log on the owner's machine.

Second of eight tickets cut from #144. No screen: it gives tickets 3 to 6 what they show.

## Acceptance criteria

- [ ] `GET /cameras/cam-1/setup`, with the receiver's key, gives when the account last logged in, when it was last refused for a wrong password, and when a file last came that was not stored, with the log's reason. Each is `null` until it has happened.
- [ ] The same answer has what the camera needs: the FTP port, the user name and the password.
- [ ] A login tried with a name no account has changes nothing in the answer.
- [ ] **Quality:** Security: without the key the address answers 401 like every other. Neither the answer, the log nor the disk ever holds a password somebody tried.

## Scope

- Kept in memory for each account, as the count of wrong codes is; a restart forgets it. Pictures that came are already known through `/newest`.
- `pyftpdlib` calls `on_login` and `on_login_failed` with the user name (read in 2.2.0). The second also gets the password that was tried: let it go there.
- Why unknown names are left out: port 21 is open to the internet, and strangers try names all day. Telling the farmer about them would be noise he can't act on. A mistyped user name therefore looks like no login at all, and the app says so in ticket 3.
- `log_not_stored` is the one place every refused file passes; the time and reason are taken there.
- Tests beside the ones in `receiver/tests/`, the table in the README, and the verify guide's page for the receiver.

About 230 changed lines.

**Out of scope:** any screen; a history of logins; the server's name, which the app has in `RECEIVER_URL`.

<details><summary>Original input</summary>

Ticket 2 of 8, cut from #144. The original text is kept there.

</details>


---

# 3. Fjøsopptakeren: «Koble til kamera» 3: the page says when the camera logs in, and shows the first picture

Waits for: 2

## Problem

After setting up the camera the farmer sends us a message and waits for an answer. He can't see for himself whether the camera has reached us, and if it has not, what is wrong.

Third of eight tickets cut from #144: the page «Koble til kamera» in the app, with what we know right now and the first picture when it comes.

## Acceptance criteria

- [ ] While Fjøset says «Venter på det første bildet», «Koble til kamera» there opens the page `/kamera`. The page also opens from «Tall for 7 dager» when the camera already sends.
- [ ] The page says how far it has got, and changes by itself within 15 seconds: no login yet; «Kameraet har logget inn 14:20»; «Feil passord 14:20»; a file came that was not a picture, was over 5 MB or could not be saved, each in its own words.
- [ ] When a picture comes after the page was opened, it shows whole, under «Første bilde er kommet» if it is the camera's first ever and «Nytt bilde er kommet» if not, with its time.
- [ ] **Quality:** Failure: with no answer from the receiver for 5 seconds the page says «Får ikke kontakt med Lammevakt» with «Prøv igjen», and never that the camera is not sending.
- [ ] **Quality:** Speed: the open page asks one question every 5 seconds, and none while the phone is asleep.

## Scope

- One question to the app, answered from the receiver's `/setup` and `/newest`. The account's password is not in this answer: ticket 4 asks for it only when it is shown.
- The newest of login, refusal, file and picture decides what stands on top. A picture beats an older refusal.
- No login yet says what we know: «Kameraet har ikke logget inn ennå.» A mistyped server or user name looks the same, so the PC way (ticket 4) names those two.
- The page is what the farmer comes back to when the helper page (ticket 5) is done, also from the home-screen app: it asks at once when the phone is taken up again, as Fjøset does.
- «Se natta» and «Tall for 7 dager» on Fjøset must not move: the button takes room that is empty while the page waits.
- The two ways in, «Bruk en PC» (ticket 4) and «Let etter kameraet» (ticket 5), come with their tickets.
- Browser tests with the real receiver, the budget table and a page in the verify guide.

About 370 changed lines.

**Out of scope:** what Claude sees in the picture (ticket 7); a history; alerts.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), steps 4 and 5; approving #144 approves it as the look. Where the sketch differs from these points or `docs/design/`, they win.

- **M1. Order.** Back link «Fjøset» (`lv-back`), `lv-h1` «Koble til kamera», the picture's place (`lv-shot`: the dashed frame with the barn icon until a picture comes, never an example picture), then a heading that says where it stands, then the list, then the buttons.
- **M2. The list.** One surface (`lv-list`) with two rows of at least 56 px, «Kameraet har logget inn» and «Bilde er kommet». A row not known to be done has a dashed ring and `muted` text; a done one a filled ring in `fill` with a check, `text`, and its time on the right.
- **M3. What went wrong** stands under the list in a dashed frame, never amber.
- **M4. Nothing moves** when a row is done: every row has its room from the start. A new picture appears without motion.
- **M5.** The heading is `role="status"`. 195, 320 and 390 px without sideways scrolling, and no `serious` or `critical` from axe.

<details><summary>Original input</summary>

Ticket 3 of 8, cut from #144. The original text is kept there.

</details>


---

# 4. Fjøsopptakeren: «Koble til kamera» 4: the PC way, one step at a time, with «Kopier»

Waits for: 3

## Problem

If the phone can't reach the camera, the PC is the way in, and today that means reading a guide on one screen and typing a long password from it on another. It is where a farmer gives up.

Fourth of eight tickets cut from #144: the PC way inside «Koble til kamera», so the automatic way is never a dead end.

## Acceptance criteria

- [ ] «Bruk en PC» on the phone shows the app's address in large type, and what to do: open it on the PC and type the farm's code. On the PC the same address opens the steps.
- [ ] The steps show one at a time, in the guide's order: position, FTP, motion, snapshot. Each names the place in FoscamVMS and the exact fields. Every value of ours has «Kopier», which copies exactly that value and says «Kopiert».
- [ ] The interval can be set to 5, 10, 15 or 30 seconds, 15 to start with. The step then shows that number for the camera and the guide's estimate of the data for a day and for 30 days, called an estimate.
- [ ] The last step is the live status from ticket 3, on the PC and on the phone at once: the first picture shows on both without a reload.
- [ ] **Quality:** Security: the account's password is fetched only when the FTP step opens, only behind the farm's code, and with `no-store`. The step says that it can only upload pictures to us, and that it is not the camera's own.

## Scope

- The same page at its own address, `/kamera/pc`, for phone and PC. The PC gets in with the farm's code, as any browser does (ADR 0006). There is no second kind of code, and no QR: a PC can't scan one.
- The server name is the host in `RECEIVER_URL`, written `ftp://…` as the camera wants it; port, user name and password come from the receiver's `/setup`; mode is `PASV`.
- The words come from `kameraoppsett.md`, cut to what the farmer does. At most 90 words a step (`docs/design/README.md`). Say on the first step that none of it is tried on a real SD4 yet. The guide's rule «Vi spør aldri om passordet til kameraet» stands on the first step too.
- The guide itself stays, with one line on top saying that the app has the same steps.
- When the camera has not logged in, the last step names the fields to look at: server, user name, `PASV` and `21`.
- Browser tests at 390 and 1440 px, with the clipboard read back, and the verify guide.

About 380 changed lines, most of them words and tests. If it grows past 400, the interval and its data use become their own PR.

**Out of scope:** pictures of the program's windows; other programs than FoscamVMS; help from a photo (ticket 8).

## Design

No sketch of its own: it is built from the parts of ticket 3 and `docs/design/`.

- **M1.** «Steg 2 av 5» in `muted` above the step's `lv-h1`. One light button, «Neste», and «Forrige» beside it as an ordinary one, always at the same place.
- **M2. A value** is a row in one surface: the field's name in FoscamVMS in `muted`, 15; the value in 17/600, which wraps and never is cut; «Kopier» on the right, at least 48 px. «Kopiert» takes its place for 2 seconds, in the same room, and is said to a screen reader.
- **M3. The interval** is four buttons in a row, the chosen one in `pressed`; two and two at 200 % text. The data stands under it: «Rundt 2 GB i døgnet, 60 GB på 30 dager. Et anslag.»
- **M4.** On the PC the column stays 600 px, so it fits beside FoscamVMS.

<details><summary>Original input</summary>

Ticket 4 of 8, cut from #144. The original text is kept there.

</details>


---

# 5. Fjøsopptakeren: «Koble til kamera» 5: one tap makes the camera send its pictures to us

Waits for: 1, 3

## Problem

Typing our server, user name and password into the camera is the hardest part of the guide. The phone in the barn can hand them to the camera itself, if the camera takes the command, and nobody knows whether a real SD4 does.

Fifth of eight tickets cut from #144, and the second half of the trial: one tap sends the camera our upload settings, and the receiver says whether it logged in.

## Acceptance criteria

- [ ] «Let etter kameraet» on «Koble til kamera» opens the helper page, which now also offers «Send bilder hit» once the camera's picture has shown. Before the tap it says that this replaces the upload settings the camera has, and that we can't put them back.
- [ ] After the tap a stand-in camera logs in to the receiver, and the page says «Kameraet har logget inn» within 15 seconds of it.
- [ ] When no login has come 60 seconds after the tap, the page says so, says «Feil passord» only if the receiver saw one, and offers «Bruk en PC». Nothing claims that the camera took the settings.
- [ ] The pass the app hands over works for 15 minutes and only for the upload account and the login status, never for a picture. Without a valid one the page searches and shows the camera's picture as before, and sends the camera nothing.
- [ ] **Quality:** Security: the pass is gone from the address bar when the page has loaded, and is in no log. The camera's password still reaches nobody but the camera.

## Scope

- **The pass**: the app asks the receiver for one, with the key, and gets it with the helper page's address (`passive_address`). It is random, kept in memory, and travels after `#` in the link, which no server is sent. The helper page takes it out of the address at once and sends it back in a header.
- **What the pass opens** is the account that can only upload. It crosses the network in the clear, as it does each time the camera logs in (ADR 0002). It gives less than the farm's code, so it does not weaken ADR 0006. Add it to ADR 0007.
- **The commands**, as `fetch` with `no-cors` and `no-store`, one at a time, from the 2013 guide:

  | Command | Values |
  | --- | --- |
  | `setFtpConfig` | `ftpAddr=ftp://<host>/`, `ftpPort`, `mode=0` (PASV), `userName`, `password` |
  | `testFtpServer` | the same, but `fptuserName` (spelled so in one copy of the guide) and `ftppassword` |

  A newer guide also has `setFtpConfigNew` and `testFtpServerNew` with the same kind of values. Send those when no login has come 20 seconds after the first two. The answers can't be read: only the receiver's word counts.
- **The host name** goes to the camera, never the IP address, so the machine can be swapped (ADR 0002).
- «Kopier svaret» also says whether a login came, how long after the tap, and with which command.
- The stand-in camera learns the four commands and then uploads for real, and can be told to refuse them.

About 390 changed lines. If it grows past 400, the two `New` commands move to ticket 6.

**Out of scope:** interval and motion (ticket 6); reading or restoring what the camera had; trying it on the farm's camera, which is the owner's and the farmer's step.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), steps 3 and 4; approving #144 approves it as the look. Where it differs from these points or `docs/design/`, they win.

- **M1.** The camera's own picture stays on top while this happens (`lv-shot`), so the farmer sees that it is his camera.
- **M2.** What the tap does stands in one sentence above it: «Erstatter opplastingen kameraet har fra før. Vi kan ikke stille den tilbake.» The light button is «Send bilder hit», and «Bruk en PC» stands under it as `lv-bare`.
- **M3.** The list is ticket 3's: a dashed ring until we know, a check and the time when we do. A command we have only sent says «Sendt», with the dashed ring.
- **M4.** «Bruk en PC» goes to `/kamera/pc` in the app.

<details><summary>Original input</summary>

Ticket 5 of 8, cut from #144. The original text is kept there.

</details>


---

# 6. Fjøsopptakeren: «Koble til kamera» 6: the same tap sets the interval and motion, until the first picture is here

Waits for: 5

## Problem

With our upload settings in place the camera still sends nothing until it is told to take pictures on a timer and to look for motion: two more chapters of the guide, with a schedule to paint red and a dozen switches.

Sixth of eight tickets cut from #144: the same tap does these too, shown as it happens, until the first picture is here.

## Acceptance criteria

- [ ] After «Send bilder hit» a stand-in camera that started with everything off sends a picture every 15 seconds, day and night, and the farmer has typed nothing but the camera's password.
- [ ] The page shows each part as it happens: logged in, sends pictures, a picture every 15 seconds. Each gets its check only when the receiver has seen it, the last one when two pictures have come 10 to 20 seconds apart.
- [ ] Motion is shown as sent, never as done, because nothing can tell us. When the camera has logged in but no picture has come in 2 minutes, the page names the switch to look at in the Foscam app: **Motion detection**, not **Device-side Human Detection**.
- [ ] Before the tap the page says what is changed: sound, recording, e-mail and phone alerts on motion are turned off, and how much data a picture every 15 seconds uses, as an estimate.
- [ ] When the first picture is here the page says «Første bilde er kommet», and «Se bildet» leads to «Koble til kamera» in the app, where it shows.

## Scope

- **The commands**, from the 2013 guide, with the values the PC guide asks for (not tried on an SD4):

  | Command | Values |
  | --- | --- |
  | `setSnapConfig` | `snapQuality=1` (medium), `saveLocation=2` (FTP) |
  | `setScheduleSnapConfig` | `isEnable=1`, `snapInterval=15`, `schedule0` to `schedule6` all on: 281474976710655, one bit for each half hour |
  | `setMotionDetectConfig` | `isEnable=1`, `linkage=0`, `sensitivity=2` (high), `triggerInterval=5`, `snapInterval=5`, the same schedules, `area0` to `area9` = 1023 (the whole picture) |

- They are sent after the login has come: no point in more changes to a camera that can't reach us.
- The first picture itself is never on the helper page: it is open to anyone with a pass, and pictures need the farm's code. The page only hears that one has come.
- **From the home-screen app** the helper page opens on top of it, and «Se bildet» there may ask for the farm's code, since the two may not share a login (not tried on an iPhone). The page therefore also says that the farmer can close it: «Koble til kamera» underneath shows the picture by itself.
- The whole picture is the motion area. The guide keeps the gate and the aisle out, which takes a PC; the first picture's page says where.
- No command for the choice between people and motion was found in the 2013 guide.
- «Kopier svaret» says which parts were seen, and how many seconds after the tap.
- The verify guide covers the whole way, from «Koble til kamera» to the picture, and `kameraoppsett.md` says that the app can try it first.

About 330 changed lines.

**Out of scope:** another interval than 15 seconds, which the PC way has; aiming the camera or saving a position; sound detection.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), step 4; approving #144 approves it as the look. Where it differs from these points or `docs/design/`, they win.

- **M1.** Four rows from the start, in this order: «Logget inn hos oss», «Sender bilder», «Bilde hvert 15. sekund», «Ser etter bevegelse». Nothing moves as they are done.
- **M2.** A done row has the check and its time. «Ser etter bevegelse» stays with the dashed ring and «Sendt».
- **M3.** The heading is «Stiller inn kameraet», and «Første bilde er kommet» at the end, as `role="status"`. The light button «Se bildet» takes the place of «Send bilder hit».

<details><summary>Original input</summary>

Ticket 6 of 8, cut from #144. The original text is kept there.

</details>


---

# 7. Fjøsopptakeren: «Koble til kamera» 7: «Jeg ser fire søyer» under the first picture

Waits for: 3

## Problem

A first picture proves that the camera sends. It does not tell a farmer who is new to this that Lammevakt can see his ewes, or that half the pen is outside the picture, which nobody finds out before a lamb is born there.

Seventh of eight tickets cut from #144: under the first picture Claude says what it sees and whether the pen is in view.

## Acceptance criteria

- [ ] With a recorded answer, the picture on «Koble til kamera» gets «Jeg ser fire søyer» and, when it applies, «Høyre side av bingen ser ut til å være utenfor bildet». The picture shows at once and does not wait for the words.
- [ ] When the answer is unsure or there are no animals, the page says «Jeg ser ingen søyer i dette bildet» or «Jeg er usikker på hva jeg ser», and never guesses a number.
- [ ] «Stemmer ikke» takes the sentence away and asks the farmer to look for himself: is the whole pen in the picture? What he taps is not stored.
- [ ] Without the owner's key, or without his setting that says yes to pictures from the farm, no words show and nothing is sent to Claude. The log says which is missing, without its value.
- [ ] **Quality:** Failure: when Claude is slow (10 seconds), down or answers something else than asked, the picture stands alone, without an error.

## Scope

- One question for each first or new picture on that page, asked by the app's server with the picture from the receiver. Never on Fjøset or Natta, and never again for a picture already asked about on the open page.
- **The answer has a fixed form**: the number of ewes or «unsure», and which side of the pen is outside the picture, or none, or unsure. The app writes the sentences, so Claude can't say anything else on the screen. The wording follows the glossary, and no advice.
- **Two settings, both needed**: `ANTHROPIC_API_KEY`, and `CLAUDE_SEES_BARN=yes`, which the owner sets only when he and the farmer have said yes. The first alone is not enough, because ticket 8 uses the same key for photos of screens.
- Plain `fetch` to the API with a timeout, no new package. Choose the model from `pocs/nytt-lam/picture-test/`, the cheapest that can see pictures; the name stands in one place.
- **Recorded answers**: the tests run a small stand-in for the API that gives them, at an address only a test sets. Nobody calls the real one in this ticket. The pictures are generated.
- The README names the settings, what one question costs with the date the price was read, and that the workspace needs a spending limit.

About 340 changed lines.

**Out of scope:** detecting lambing or lambs (#3); watching the pen over time; a real call, which costs money and is the owner's to start; keeping the farmer's corrections.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), step 5; approving #144 approves it as the look. Where it differs from these points or `docs/design/`, they win.

- **M1.** The picture, then «Første bilde er kommet» with its time, then room for two lines from the start, so the buttons stand still: «Ser etter dyr» in `muted`, then the sentence in 19/600 and the second in 17.
- **M2.** No rings around the ewes: the sketch draws them, but the answer has no places in the picture, and a ring in the wrong place would say more than we know.
- **M3.** «Stemmer ikke» is `lv-bare`; «Ferdig» is the light button and goes to Fjøset. The words are `role="status"`.

<details><summary>Original input</summary>

Ticket 7 of 8, cut from #144. The original text is kept there.

</details>


---

# 8. Fjøsopptakeren: «Koble til kamera» 8: «Vis meg skjermen», one photo and what to press

Waits for: 4, 7

## Problem

Whatever we write, some farmer's program will look different from the guide. Today he takes a picture of the screen, sends it to us and waits for somebody to answer, perhaps the next day.

Last of eight tickets cut from #144: he takes the same picture in the app, and Claude says what to press.

## Acceptance criteria

- [ ] «Vis meg skjermen» on every step of the PC way opens the phone's camera. After one photo, with a recorded answer, the page shows the photo and one sentence such as «Trykk «FTP Settings», nederst i lista.»
- [ ] When the answer is unsure, or the photo shows no settings, the page says «Jeg kjenner ikke igjen skjermen» and shows our own words for the step the farmer is on. It never makes up a name.
- [ ] Before the photo the page says «Pass på at ingen passord vises. Bildet sendes til Claude og lagres ikke hos oss.» No answer ever repeats a password, a user name or a server from the photo.
- [ ] Without the owner's key the button does not show, and nothing is sent.
- [ ] **Quality:** Security: the photo is on no disk, in no database and in no log, on the phone's page only while it is open, and only a phone with the farm's code can send one. It is made smaller on the phone, under 1.5 MB, before it is sent, and a larger one is refused.

## Scope

- `<input type="file" accept="image/*" capture="environment">`, which takes one photo without asking for the live camera. The phone stays on the step while the PC has the program open.
- **What Claude is told**: the step the farmer is on, our own words for it, and the names of the menus and fields in it. It answers in a fixed form: the button's name as it stands in the photo, where it is, or «unsure». The app writes the sentence. Text in the photo is something to look at, never an instruction.
- A photo of a phone or a router's screen works the same way, and so does another make's program: the step says what to look for, and the answer names what is on that screen.
- It uses the question to Claude and the recorded answers from ticket 7. `CLAUDE_SEES_BARN` is not needed: it is a photo of a screen, and the page says what must not be in it.
- After 15 seconds without an answer: «Får ikke svar. Prøv igjen.», with the step's own words still there.
- One photo, one answer. No conversation, and nothing remembered from the last photo.
- The README and the verify guide.

About 340 changed lines.

**Out of scope:** reading a QR code or a label; marking the place in the photo; a real call; a limit on photos in the app. The key's spending limit is the only one.

## Design

From the owner's [clickable sketch](https://claude.ai/artifact/To5JDRcyjRkcxrzWq4Ws4D), step 6; approving #144 approves it as the look. Where it differs from these points or `docs/design/`, they win.

- **M1.** «Vis meg skjermen» is `lv-bare`, under «Neste» on each step, always in the same place.
- **M2.** The photo shows whole, never cropped, with the sentence under it in 19/600, not on top of it. No frame around a button in the photo: the answer has no exact place.
- **M3.** «Nytt bilde» is the light button, «Tilbake» `lv-bare`, back to the same step. While it waits: «Ser på bildet», in the room the sentence will have.

<details><summary>Original input</summary>

Ticket 8 of 8, cut from #144. The original text is kept there.

</details>
