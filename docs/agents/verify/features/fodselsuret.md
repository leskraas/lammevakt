# Fødselsuret

`pocs/fodselsuret/`: open the app with the farm's code, start a lambing, see its clock, log «Vannblære» and «Lam født»,
end it, take back the last step, see what was not saved, open one lambing's page with its steps, where each step's time can be
set, and see the finished ones.

## Sub-features

- The code screen: «Gårdskode», once per phone. The cookie is made from the code and `DATABASE_URL` with scrypt; a phone with a
  cookie from before #118, made from the code alone, gets the code screen again.
- «For mange forsøk. Prøv igjen etter 03:23.» from the tenth wrong code within 10 minutes, one count for the whole farm, in the
  database. Until then the right code is refused too. A phone already let in goes on as before. «Åpne» stands still.
- The list of ongoing lambings, nearest limit first, or «Ingen fødsler i gang».
- «Fødsel i gang» with an optional name, and «Ferdig».
- «Vannblære»: the 30-minute clock takes the straining clock's place. It can be logged once, or skipped,
  and not after a lamb: then it stays in its place, greyed out.
- «Lam født», once for each lamb: the 1-hour clock starts again at each. The button has the number of lambs and the last one's time.
- «er ikke lagret» with «Prøv igjen» and «Forkast»: in the lambing for a step, as its own card without a clock for a start.
- A step the server refuses, since the other phone ended the lambing or logged a newer step, has the reason and only «Forkast»,
  also when it was tapped without contact and the page asks again by itself.
- The bar with «Angre» after each start, step and «Ferdig»: «Søye 2417: Vannblære 03:12». It goes at the next tap on a step or a
  start, an undo on another lambing's page, or a reload, never by itself.
- «er ikke angret» in the bar, dashed: with «Prøv igjen» without an answer, or with the reason and only «Forkast» when the
  other phone has logged a newer step.
- A step on a lambing whose start the other phone undid: the name without «ferdig», and ««Fødsel i gang» 03:12 er angret.» as the
  reason. «Forkast» takes the lambing away.
- «Endre» on a lambing: its page, `/fodsel/<id>`, with the clock, a line for each step («02:48 Vannblære», «03:12 Lam født, lam 1»)
  and «Angre «Lam født» 03:12» for the last step, also after a reload. «I gang» and the phone's back lead to the list, at the
  same lambing. Undoing «Fødsel i gang» there leads to the list too.
- «Ferdige», always in the list's header: `/ferdige`, the finished lambings, the last one finished first, each with «5. april, 11:31–14:34» and
  «2 lam», or nothing about lambs when none was logged. A lambing that took over 20 hours has the last date too. Empty: «Ingen ferdige fødsler ennå.»
- A finished lambing's page, `/fodsel/<id>` too, from «Ferdige» or from its «ferdig» line in the list: «2 lam på 3 t 3 min», or
  «30 min fra start til ferdig» without a lamb, the date it started, and the date it ended when it took over 20 hours («21. desember–23. desember»), every step and «Ferdig», and «Angre «Ferdig» 14:34». No time can be
  changed. After the undo it is the ongoing lambing's page. «Ferdige» at the top leads there also when the line opened it; the
  phone's back leads to where it was opened.
- On a lambing's page: a step that is not saved has the same message as in the list, under the clock. An undo that failed takes the
  button's place, dashed: ««Vannblære» 03:12 er ikke angret.» with «Prøv igjen», or with the reason and only «Forkast».
- «Endre tid» on each step of an ongoing lambing there, with the last step's form open from the start and again after «Angre «Ferdig»»: «−5 min», «−1 min», the phone's own time picker,
  «Mellom 01:50 og 03:12» (the first step: «Senest 02:48»), and «Lagre tid». One form at a time; its row says «Lukk». The two
  buttons change only the field. Saved, the form closes, the clock follows and «Endre tid» has the focus.
- A time outside the range: a 2 px edge on the field, «Må være mellom 01:55 og 03:12.» in the range's place, and a dark «Lagre tid»
  that does nothing. «Lagre tid» never moves, whatever stands above it.
- A time without an answer: the form keeps it, with ««Vannblære» 02:43 er ikke lagret. Tiden er fortsatt 02:48.» and «Prøv igjen».
  With the form closed, and in the list, the same message has «Prøv igjen» and «Forkast». No other button sends that time. A lamb's
  message has its number: ««Lam født, lam 4» 10:49 er ikke lagret.»
- A time the server refuses, since the steps changed on the other phone: the form closes, and the message under the clock says
  ««Vannblære» 02:43 er ikke lagret. Må være mellom 02:50 og 03:12.», or «Fødselen er ferdig 03:10.» on the finished lambing's page and in the list, with only «Forkast». It is
  scrolled into view.
- «Ingen kontakt siden 03:12» above the start field, from the first request that fails until one is answered.
- With larger text the pairs stack: the start field above «Fødsel i gang», and «Prøv igjen» above «Forkast» in the dashed frame,
  at 300 px and narrower, a step's time field below «−5 min» and «−1 min» at 350 px and narrower, and «Vannblære» above «Lam født» and the name above «Ferdig» at 250 px and narrower. «Endre» stands
  below the two steps at 300 px and narrower. A long time breaks between the hours and the minutes when it has no room: «1 t»
  above «30 min». Nothing runs outside its card, and the page is no wider than the phone. A 390 px phone with the text at 200 %
  is 195 px. At 190 px and narrower the dashed frame has less room at its sides, so «Vannblære» keeps off its line.
- «Ingen kontakt.» with «Prøv igjen», when the server can't answer as the page opens.

## How to get to it

`pnpm --dir pocs/fodselsuret install --frozen-lockfile`, then
`PORT=4120 pnpm --dir pocs/fodselsuret dev`, then `http://127.0.0.1:4120/` and the code `lam-eksempel`.
It is ready when `/` answers 200. Needs no account or key: the database is in memory, starts empty and is gone
when the server stops. `SEED="Søye 2417:130,Binge 3:82"` in front starts lambings that many minutes ago.
A third number is a water bag that many minutes ago: `SEED="Søye 2388:80:24"` shows «6 min igjen til 30 min».
The numbers after that are lambs, and the water bag may be empty: `SEED="Søye 2388:152:77:48,Binge 3:82::60:10"`.
A number after `/` is «Ferdig» that many minutes ago: `SEED="Søye 2291:1723:1608:1586:1564/1540,Binge 1:2700/2560"`.

«Ingen kontakt.»: start it with `FARM_CODE=for-kort`, which is under 10 characters. `/` answers 500, and
`FARM_CODE must be set` stands in the server's output and nowhere else. The same with a malformed `DATABASE_URL`, or none in the production build (`DATABASE_URL must be set`).
With `DATABASE_URL=` pointing at nothing, such as `postgres://a:b@127.0.0.1:1/c`, the code screen
shows, and any code leads to «Ingen kontakt.»: without the count nobody new gets in.

To drive the production build instead: `pnpm --dir pocs/fodselsuret build`, then
`FARM_CODE=lam-eksempel DATABASE_URL=memory HOST=127.0.0.1 PORT=4120 node pocs/fodselsuret/.output/server/index.mjs`.

## Driving it with Playwright

- `getByLabel('Gårdskode')`, button «Åpne»; the count is the `h1`.
- The refusal: 10 wrong codes on the page, or replay its POST to `/_serverFn/` with another code in the body. It answers 200, with
  `wrong` or `refused` in the body, and only the right code gives a `set-cookie`. `farm codes refused` stands in the server's
  output. Start the server again to forget the count. The wait itself, without waiting: `e2e/tries.spec.ts`.
- `getByLabel('Søye eller binge')`, button «Fødsel i gang». Each ongoing lambing is a `listitem` with its name as
  an `h2` and a button «Ferdig, <name>». After «Ferdig» its line reads «<name> ferdig 03:12» until a reload or
  the next start.
- Button «Vannblære, <name>». Once logged it has a check and its time, its name has the time right after
  the word («Vannblære 02:48, Søye 2388»), and it is `aria-disabled` but keeps the focus. The lambing moves to its
  new place and has the class `new` for 1.6 s. After a lamb without a water bag it is `aria-disabled` too, without a time.
- Button «Lam født, <name>», and after a lamb «Lam født, 1 lam 02:24, <name>». The class `new` as above.
- To stop the server, abort `**/_serverFn/**` with `page.route`: the database in memory is gone when the real one stops.
  Buttons «Prøv igjen, <name>» and «Forkast, <name>». The message says ««Vannblære» 03:12 er ikke lagret. Klokka går
  fortsatt fra 01:02.», and a second step joins it with «og». A new tap on a step that failed is «Prøv igjen»,
  but on «Lam født» it is one more lamb.
  A tap is asked for twice, and then the list. The message comes when the first try gets no answer: at once for an aborted
  request, after 12 s for a server that hangs, whose other buttons wait for up to 36 s.
- To get a refusal, use two phones: end the lambing on one, then tap «Vannblære» on the other without a reload. The lambing
  becomes its line «<name> ferdig 03:15» with the message under it: ««Vannblære» 03:16 er ikke lagret. Fødselen er ferdig 03:15.»
  Or log «Lam født» on one, then tap «Vannblære» on the other: «Siste steg er «Lam født» 03:12.»
  Or tap «Ferdig» on a phone without contact, log «Vannblære» on the other in a later minute, then tap «Prøv igjen» with contact:
  ««Ferdig» 03:11 er ikke lagret. Siste steg er «Vannblære» 03:12.» If the lambing is ended after that, the message stays under
  its line with «Fødselen er ferdig». «Ferdig» on a lambing that is already finished is no refusal: its line has the first time.
- To get the reason for a step that waited: tap «Vannblære» without contact, end the lambing on the other phone, then show the
  page again with contact. Without a tap it becomes the same line and message. A waiting «Ferdig», or a step that was saved
  when only its answer was lost, leaves the line without a message: that step comes with the list, so nothing more is sent. Any
  other waiting step is one POST each time the page is shown, until its answer comes.
- When only the list gets through (abort the POSTs), the line and the reason have the time from the list. A waiting «Ferdig» is
  then the line without a message.
  The same shows when the POST gets no answer yet (hold it in `page.route`) and the page is shown again: the tap's own tries go on,
  and the page doesn't ask about it again until they are over.
- Button «Angre, <name>» in the bar (`.lv-undo`), and after a failed undo «Prøv igjen, <name>» or «Forkast, <name>» there. The
  lambing has the clock from before, the class `new` and the focus. An undone start leaves the list, and the `h1` has the focus.
  Two lambs saved with one «Prøv igjen» share the bar: «A: Lam født 03:12 og 03:14». «Angre» takes the last one, and the bar
  stays with the first. A refused bar stays at the next step too, above that step's own bar, until «Forkast» or a reload.
  For a refusal: «Vannblære» on one phone, «Lam født» on the other, then «Angre» on the first.
  When the other phone then takes its own step back, the bar, or a refused step, has «Prøv igjen» once the page is shown again.
- Link «Ferdige». Its rows are the `listitem`s in `.lv-list`, each with one link; the «ferdig» line in the list is a link too. Back in
  «Ferdige» the lambing has the focus. The number on a finished lambing's page is in `.lv-num` and the date in `.lv-facts`.
- Link «Endre, <name>». On the page the name is the `h1` and has the focus, the steps are the `listitem`s in `.lv-list`, and the
  undo, or its failure, is in `.undo`. Its buttons have no name of a ewe: «Angre «Vannblære» 02:48», «Prøv igjen», «Forkast».
  Back in the list the lambing has the focus and is where it was on the screen. The bar in the list and the page show the same undo.
- Buttons «Endre tid, Vannblære» and «Lukk, Vannblære», with «Lam født, lam 1» for a lamb. The form is `.lv-time`; its field is
  `input[type=time]`, labelled «Ny tid for «Vannblære»», and takes `fill('02:43')`. Its buttons have no name of a step. «Lagre tid»
  is `aria-disabled` for a time outside the range: tap it with `force`. The field shows AM and PM when the browser's own language does.
- A new time is a POST with the lambing's id, the step's own id and `at` in ms. Replay it with another `at`: outside the range or in
  the future it answers 200 with `refused` in the body, and the times after a reload are as before. The same minute again changes nothing.
- For a refused time, use two phones: set «Fødsel i gang» later on one, then «Vannblære» to before it on the other. `e2e/time.spec.ts` does it.
- To count requests while moving, abort `**/*` after the list has come: nothing is asked for, not even a script, and unsaved
  steps are on both. `e2e/page.spec.ts` and `e2e/ended.spec.ts` do it.
- When every answer to an undo is lost, the bar says «er ikke angret» until the page is shown again and the list tells. For an
  undone start the page asks once more by itself, since that lambing is in no list. The same when the other phone has tapped a new
  «Ferdig» since: the page has the new one, with «Angre».
- An undo is a POST with the lambing's id and the step's own id, which the list has. Replayed, it takes back nothing more.
  Replaying the start, step or «Ferdig» that was undone doesn't bring it back.
- To lose only the answer, `route.fetch()` and then `route.abort()`.
- A second phone, or a phone without the code, is a new browser context.
- The list's own request is the GET to `/_serverFn/` right after the right code, and each time the page is shown
  again. Replay the list's request with its headers but no cookie, or a made-up one: the answer is the same as
  for nobody, and differs from the farm's. A start, a step, a «Ferdig», an undo and a new time are POSTs; without the code they answer 401.
- A start, a «Vannblære», a «Lam født» and a «Ferdig» carry the time of the tap, in ms, and a key the phone made:
  replaying a start with the farm's cookie gives the same lambing, not a new one, and a «Lam født» the same lamb. The list has each step's key.
  The server refuses a time in the future, a step or a «Ferdig» before the last step, both by the whole minute, a second
  «Vannblære» with another key, a «Vannblære» after a lamb, and any step on a finished lambing. It still answers 200, with the list and `refused` in the
  body. `last` in `refused` is the lambing's last step and its time, or `undone` and the time of the start that was taken back. It is missing for a time in the future on an ongoing lambing,
  but not for a «Vannblære» after a lamb.
  `water_bag was refused` stands in the server's output, and never in the answer or on the page.
  The page then shows «er ikke lagret», without «Ingen kontakt», and with «Prøv igjen» only when there is no `last`.
  Not for the second «Vannblære»: that one is shown as logged, without a message.
- The log of changes (`action_log`) has no screen and no request, and lives in the server's memory.
  `pnpm --dir pocs/fodselsuret exec playwright test e2e/actions.spec.ts` runs the actions and reads it, without a
  browser or a build: one row per change, none for a repeat or a refused actor, and no change without its row.
- `e2e/clock.spec.ts`, run the same way, tests which clock runs, when its limit is reached, and which times a step can have, also across midnight.
- `pocs/fodselsuret/e2e/water-bag.spec.ts` runs axe on the list with a logged «Vannblære»: no `serious` or `critical` finding.
- `pocs/fodselsuret/e2e/` does all of this.
- Evidence: screenshots at 195, 390 and 1440 px, and the answers to the replayed requests.

## Gotchas

- Use a phone context (`isMobile`, `hasTouch`, 390 × 844) before calling `tap()`.
- Every button in the list, the undo bar and a lambing's page, and every link to a lambing, ignores taps for 600 ms after the list changes, a message
  comes, or the page is opened or left: wait before tapping. A back link ignores them for 600 ms after another back link.
  «Lagre tid» and «Angre» also wait 600 ms after a form is opened or closed; «Endre tid», «Lukk», «−5 min» and «−1 min» never wait.
- A page clock that runs ahead (`page.clock.fastForward`) makes every tap, a start too, a time in the future: reload
  first. Even 700 ms is refused when it crosses into the next minute: wait with `page.waitForTimeout` instead.
- The other phone's changes show after a reload or when the page is shown again, not live.
- `SEED="A:119"` or `SEED="A:60:29"` passes the limit within a minute.
- The count is the farm's, not the phone's: a test that uses it up shuts out every new context.
- Every address but `/`, `/ferdige` and `/fodsel/<id>` of an ongoing or a finished lambing leads to `/`.
- The session cookie is `Secure` in the production build. Chromium keeps it on `127.0.0.1` over HTTP; other
  clients may not.
- `pnpm check` uses the ports 4112 to 4202, so two copies of the tests can't run at once on one machine: servers go missing halfway.
