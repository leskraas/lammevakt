# The ten tickets of #20, word for word

`Part of #20` and `Blocked by` are added when they are filed.

---

# 1. Fjøsopptakeren: «Varsler» 1: one button turns alerts on, with the key pair for web push

Waits for: nothing

## Problem

The farmer's phone can't be told anything while the app is closed. Before any alert can be sent, the phone must give permission and the app must remember it. Web push also needs a key pair, which only the owner can make.

This is the first of ten tickets cut from #20.

## Acceptance criteria

- [ ] On «Varsler» (`/varsler`), one tap on «Slå på varsler» and a yes to the phone's question stores the phone's subscription in the database. The heading becomes «Varsler er på» and still says so after a reload. The same phone twice is stored once; two phones are stored as two.
- [ ] When the app or the database refuses, or has not answered in 10 seconds, the line under the button says «Ikke slått på. Får ikke kontakt med Lammevakt.», the heading stays «Varsler er av», and the same button works once there is contact again.
- [ ] «Put it online» in the POC's README, and the PR, name the two settings of the key pair, say which is secret and where they are entered, and give the one command that makes a pair. The command has been run with a made-up pair. The run returns the owner's step in `human_steps`, so that the owner is asked before the merge.
- [ ] **Quality:** Failure: with the pair missing, half there, or two keys that do not belong together, only turning alerts on fails, as above. All other pages work, and the log says what is wrong without either key.
- [ ] **Quality:** Security: only a phone with the farm's code can store a subscription, and the app takes only a push address with `https:`, or `http:` to 127.0.0.1 for the tests. The private key is in nothing the phone gets, the log has neither a key nor a phone's push address, and no key is in the repo, an issue or a screenshot.
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

The page «Varsler» with its off and on states, the phone's subscription in the database, and the key pair. **Nothing is sent yet, and «Fjøset» has no way to the page until the tenth ticket**, so no farmer turns on alerts that don't come. Tests and QA open `/varsler` by its address.

- **The key pair.** Two settings in the app's Vercel project, for production: `VAPID_PUBLIC_KEY` (not secret, the phone gets it) and `VAPID_PRIVATE_KEY` (secret). The owner makes the pair on their own machine with `npx web-push@4.0.0 generate-vapid-keys`; no agent makes or sees it. The README says that a new pair ends every phone's subscription, so that each phone must turn alerts on again. Tests and QA make their own pair on each run.
- **Do the two belong together?** `web-push` signs with a pair that does not match without a word, so the app works out the public key from the private one and compares.
- **The limit in the text** comes from the receiver in the fifth ticket (M13). Until then the page says «på en stund» where «på 10 min» will stand, and never a number written into the page.
- **The database** is the one the marks use, with a table of its own for phones. The app makes it the first time a phone is stored, never when a page opens.
- The phone can only subscribe with a service worker. `sw.js` lies in `public/`, outside the door (ADR 0006), so that a phone with an old code still gets it. It does nothing yet.
- Verify guide: a page about alerts, with the settings to launch with.

**Known traps** (probed for #20): Chromium in Playwright refuses to subscribe, so the test must stand in for `pushManager.subscribe`. Notifications are always denied in the headless shell, Playwright's default, and work in full Chromium (`channel: 'chromium'`).

This is the tightest of the ten, so nothing should be added to it. If it still ends a little over 400, keep it whole and say so in the PR: the key pair, the stored phone and the button can only be tried together.

**Out of scope:** the test alert (second ticket), turning off (third), a phone that says no or can't (fourth), «Når du ikke hører varselet» (fifth).

About 390 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**, without the list at the bottom and «Slå av varsler», which come later

- Off: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-desktop.png)
- Off, no answer: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-failed-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-failed-after-desktop.png)
- On: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-desktop.png)

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M3, in part. The page.** Back link «Fjøset», then an `h1` (22/600) with its icon 10 px before it: slashed bell and «Varsler er av», or bell and «Varsler er på». It takes the focus when the page opens. Body text 17/400, 8 px below. 16 px side margin, at most 600 px wide.
  - Off: «Slå dem på, så får denne telefonen ett varsel når det ikke har kommet bilder på en stund, og ett når de er tilbake.»
  - On: «Denne telefonen får ett varsel når det ikke har kommet bilder på en stund, og ett når de er tilbake.»
- **M4, in part. One button, one place.** «Slå på varsler», the page's only light button, 56 px high, 184 px from the top at 390 px; «Slår på» while it works. When alerts are on its place stays empty until the second ticket, and nothing else moves.
- **M5, in part. The status line** (`role="status"`, 15/400) under the button, in 40 px of reserved room: «Ikke slått på. Får ikke kontakt med Lammevakt.» The heading stays, and the same button tries again.
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

**Design system.** This ticket adds the icons bell and slashed bell.

---

# 2. Fjøsopptakeren: «Varsler» 2: «Prøv varselet» sends a test alert, and says when it has come

Waits for: 1

## Problem

The farmer must know before the night that an alert gets through to this phone. A phone that only says «på» proves nothing about the way there.

This is the second of ten tickets cut from #20.

## Acceptance criteria

- [ ] «Prøv varselet» sends one alert from the app by the push service to this phone and no other. The phone shows «Prøvevarsel» with «Varsler når fram til denne telefonen.»
- [ ] The line says «Prøvevarsel sendt 21:40» once the app has sent it, and «Prøvevarsel kom 21:40» with a check only when this phone has received it. After 30 seconds without it: «Sendt 21:40, men ikke kommet ennå.» A test that comes later turns the line to «kom», and an earlier test never counts for a later one.
- [ ] When the app does not answer, or the push service refuses or has not answered in 5 seconds, the line says «Ikke sendt. Får ikke kontakt med Lammevakt.» and the button can be used again.
- [ ] A tap on the alert opens «Fjøset», also when the app stands open on another page.
- [ ] **Quality:** Security: a test goes only to a phone stored by «Slå på varsler», and only somebody with the farm's code can send one. When sending fails the log says the push service's host and what it answered, and neither a key nor the phone's push address.
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

Sending with web push, what the service worker does with it, and «Prøv varselet» on «Varsler». The blind alert goes the same way later (sixth ticket).

- **`web-push` 4.0.0** makes the message, and our own `fetch` sends it with a 5-second limit. Its own `sendNotification` always speaks TLS, so it can't be tried against a push service on the machine (`EPROTO`); `generateRequestDetails` with `fetch` can, with 201, 410 and 503 as answers. Both probed.
- **The contact address** web push asks for is the app's own `https:` address, never a person's e-mail.
- **The test carries its own id**, so that the page can tell which one came.
- QA and tests use a push service of their own on the machine, as #20 says. That it arrives on the farmer's iPhone belongs to the run at the first farm.

**Known traps** (probed): a push reaches the service worker in a test with the browser's `ServiceWorker.deliverPushMessage`, in full Chromium only. Playwright can't tap a notification: send `notificationclick` in the worker instead. The page that is open then went to «Fjøset» with `navigate`, while `focus` and `openWindow` were refused without a real tap. So `focus` must not stop the rest, and **a tap with the app closed can only be tried on a phone**.

Debt: a tap with the app closed is not tried before the run at the first farm.

**Side by side:** with the third, fourth and fifth ticket.

**Out of scope:** forgetting a phone that has removed the app (eighth ticket); trying again by itself.

About 380 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**

- On: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-desktop.png)
- Test arrived: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-came-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-came-after-desktop.png)
- Test not sent: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-failed-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-failed-after-desktop.png)

There is no picture of the late test: it is the same line without the check.

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M4, in part.** On: «Prøv varselet», an ordinary button, in exactly the place of «Slå på varsler», so nothing moves when alerts are turned on; «Sender» while it works, and never still «Sender» once the line below has its answer.
- **M5, in part. The status line** says, as it happens:
  - «Prøvevarsel sendt 21:40», without a check, when the app has sent it.
  - «Prøvevarsel kom 21:40», with a check, only when this phone has received it.
  - «Sendt 21:40, men ikke kommet ennå.», without a check, when it has not come after 30 seconds. The button can be used again. If the test comes later, the line turns to «kom».
  - «Ikke sendt. Får ikke kontakt med Lammevakt.»
- **M12, in part.** Test: «Prøvevarsel» / «Varsler når fram til denne telefonen.» It goes the same way as a real alert: app, push service, phone. A tap opens «Fjøset», also when the app is closed or open on another page.
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

---

# 3. Fjøsopptakeren: «Varsler» 3: «På» is true, and one tap turns alerts off

Waits for: 1

## Problem

A phone the app has forgotten must not say that alerts are on: then silence would look like calm (job 3). The farmer must also be able to turn them off as easily as on.

This is the third of ten tickets cut from #20.

## Acceptance criteria

- [ ] «Slå av varsler» turns alerts off with one tap and no question, also without contact with the app: «Varsler er av» at once, and this phone gets no more. «Slå på varsler» then works again.
- [ ] A phone with alerts on sends its subscription to the app once each time the app is loaded, and once when «Varsler» is opened. One the app had lost is stored again. If the app says no to it, the page says «Varsler er av».
- [ ] Without an answer from the app, the last known state stands.
- [ ] When the phone's permission has been taken away, or the app has got a new key pair, the page says «Varsler er av». After a new pair, «Slå på varsler» works again.
- [ ] **Quality:** Speed: a phone with alerts off never asks about them. One with alerts on makes the one save above and no other question while a page stays open, so that the database can sleep. The budgets in the verify guide say so.
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

When «Varsler» may say «på», and turning alerts off.

- The state is what the phone says (permission and subscription) together with the app's last answer, which the phone keeps. The tenth ticket shows the same state on «Fjøset», so it is worked out in one place.
- Turned off without contact, the app keeps the phone's row. The push service then says that the phone is gone, and the eighth ticket forgets it.
- **Known trap:** a phone can't subscribe with a new public key before the old subscription is ended.

**Side by side:** with the second, fourth and fifth ticket.

Debt: an app left open in the background is not checked until it is loaded again or «Varsler» is opened.
Debt: a phone shut out by a new farm code goes on getting alerts. They hold no picture, and a tap ends at the code page.

**Out of scope:** the row on «Fjøset» (tenth ticket).

About 340 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**

- On, with «Slå av varsler» last: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-desktop.png)
- Off: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-desktop.png)

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M8. «Slå av varsler»**, only when on: text only, last on the page, 28 px above it. One tap, no question. It works without contact, the page says «Varsler er av» at once, and the focus moves to the `h1`.
- **M11. «På» is true.** «På» only when the phone has given permission, has a push subscription, and the app last answered that it holds it. The phone sends its subscription again once each time the app is loaded and when «Varsler» is opened, never with the question every 5 seconds, so the database can sleep. One the app has dropped is stored again; if that can't be done it reads «Av». Without an answer the last known state stands.
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

---

# 4. Fjøsopptakeren: «Varsler» 4: a phone that says no, or can’t get alerts, says why

Waits for: 1

## Problem

On an iPhone, alerts work only from the home screen and from iOS 16.4, and a no to the phone's question is hard to undo. Without words for it the farmer taps a button that does nothing.

This is the fourth of ten tickets cut from #20.

## Acceptance criteria

- [ ] The phone's question dismissed: «Ikke slått på. Telefonen har ikke fått lov ennå.», and «Slå på varsler» stays and works.
- [ ] The question refused, or alerts blocked before: «Telefonen har sperret varsler fra Fjøset.» with the three steps that open them again, and no button. When the phone is taken up again after they were followed, the page has the button.
- [ ] An iPhone in Safari, not opened from the home screen, gets the four steps to put «Fjøset» there, and no button.
- [ ] iOS before 16.4 gets «iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.», in Safari too, where the four steps would not help. Another browser without web push gets «Denne nettleseren kan ikke få varsler.» Neither has a button.
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

What «Varsler» says in the five cases where alerts can't be turned on. Tests and QA stand in for the phone: its name for itself, its permission, and whether it was opened from the home screen.

**Known trap:** a refused question removes the button that has the focus, so the focus must be moved (M6).

**Side by side:** with the second, third and fifth ticket.

Debt: the steps for a blocked phone describe an iPhone on every device.

If it grows past 400, the two texts without steps (old iOS, no web push) become a ticket of their own.

**Out of scope:** a guide for other phones; «Når du ikke hører varselet», which these states never show (fifth ticket).

About 380 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**

- iPhone in Safari, where **M9 replaces its three rows with four**: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-safari-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-safari-after-desktop.png)
- Blocked by the phone: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-blocked-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-blocked-after-desktop.png)
- iOS before 16.4: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-old-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-old-after-desktop.png)

There is no picture of the dismissed question: it is the line of M5 with the words in M6.

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M6. The phone gives no permission.** The phone's question dismissed: «Ikke slått på. Telefonen har ikke fått lov ennå.», and «Slå på varsler» stays. Refused: the page turns to M10; the button goes, and the focus moves to the `h1`, never to the body.
- **M9. iPhone, not opened from the home screen.** «Varsler er av», «iPhone gir bare varsler fra en app på Hjem-skjermen, og fra iOS 16.4.», no button, no M7, and four rows in one raised list, each with a 22 px icon in a 40 px box (`control`, radius 12):
  1. «Trykk **Del**. Ser du den ikke, åpne menyen i Safari først.»
  2. «Velg **Legg til på Hjem-skjermen**»
  3. «Slå på **Åpne som nettapp** hvis den vises, og trykk **Legg til**»
  4. «Åpne **Fjøset** derfra, og slå på varsler»
- **M10. Blocked, too old, or no web push.** «Varsler er av», no button, no M7.
  - Blocked: «Telefonen har sperret varsler fra Fjøset.» and three rows as in M9: «Åpne **Innstillinger** på telefonen», «Velg **Varslinger**, så **Fjøset**», «Slå på **Tillat varslinger**». The page reads the phone again when it is taken up.
  - iOS before 16.4: «iPhone gir varsler fra iOS 16.4. Denne har en eldre versjon.»
  - Another browser without web push: «Denne nettleseren kan ikke få varsler.»
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

**Design system.** This ticket adds the step icon box and the icons share, add, small barn, gear and toggle, and `lv-rows` if the fifth ticket has not.

---

# 5. Fjøsopptakeren: «Varsler» 5: the page says how long without pictures, and when an alert is not heard

Waits for: 1

## Problem

The farmer must know what he is promised: after how many minutes without a picture the phone says so, and when it stays quiet all the same.

This is the fifth of ten tickets cut from #20.

## Acceptance criteria

- [ ] The receiver has the limit as a setting, 10 minutes when it is not set. «Varsler» says it both when off and when on: «…når det ikke har kommet bilder på 10 min…». With the setting at 3 it says «på 3 min».
- [ ] While the receiver has not answered, and when it does not, «på en stund» stands there instead of a number. Alerts can still be turned on and off, and no button moves when the number comes.
- [ ] A receiver with an older settings file starts as before, with 10 minutes. A limit that is not a whole number of minutes from 1 up stops it, with a line that says what to fix.
- [ ] Under the button, on and off alike, «Når du ikke hører varselet» names the two cases: the phone on silent, and Lammevakt itself down.
- [ ] **Quality:** Speed: opening «Varsler» asks the receiver once, and not again while it stays open. The budgets in the verify guide say so.
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

- **The receiver owns the limit**, since it is the one that watches for silence, and the app asks for it. It is one setting, `minutes = 10` under `[alerts]` in `settings.toml`, and one new answer over HTTP that any page may ask for.
- **What stays apart:** the 10 minutes in the receiver's `store.py` decide the gaps in «Natta», and «Fjøset» has its own 10 minutes for when it can't see. Neither changes with the setting.
- An app that is newer than the receiver on the machine gets no such answer, and says «på en stund».
- A phone that can't get alerts (fourth ticket) never shows «Når du ikke hører varselet». Whichever of the two merges last sees to it.

**Side by side:** with the second, third and fourth ticket.

Debt: «Fjøset» keeps its own 10-minute limit, so with a shorter setting in QA the alert opens a page that still says the camera sends.

**Out of scope:** watching for silence (seventh ticket); changing the limit from the phone.

About 280 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**

- Off: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-off-after-desktop.png)
- On: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-varsler-on-after-desktop.png)

There is no picture of «på en stund»: it is the same text.

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M3, in part.** Off: «Slå dem på, så får denne telefonen ett varsel når det ikke har kommet bilder på 10 min, og ett når de er tilbake.» On: «Denne telefonen får ett varsel når det ikke har kommet bilder på 10 min, og ett når de er tilbake.» Without an answer, «på en stund» for «på 10 min» (settled in the spec of #20).
- **M7. When the alert is not heard**, on and off alike: heading «Når du ikke hører varselet» (17/600), then one raised list with a hairline between two rows: «Telefonen er på lydløs eller Ikke forstyrr.» and «Lammevakt selv er nede. Da sier Fjøset «Får ikke kontakt med Lammevakt».»
- **M13, in part. The minutes come from the setting**, in both texts of M3, never written into the page.
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

**Design system.** This ticket adds `lv-rows`, if the fourth has not.

---

# 6. Fjøsopptakeren: «Varsler» 6: the app sends the blind alert when the receiver asks

Waits for: 2

## Problem

Only the receiver is always on, so only it can notice that pictures stop (ADR 0004). But the app holds the phones and the key pair, and its door answers 401 to everybody without the farm's code (ADR 0006). The receiver needs a way in.

This is the sixth of ten tickets cut from #20.

## Acceptance criteria

- [ ] Asked by the receiver, the app sends each phone with alerts on one alert: «Ingen bilder siden 02:34», with «Grense 10 min uten bilder.» The time is Norwegian and has its date when it is more than 20 hours old. The minutes are the ones the receiver says.
- [ ] A phone that refuses, or a push service that has not answered in 5 seconds, does not stop the alert to the others, and the receiver has its answer within 10 seconds. The log says which push service failed and how.
- [ ] **Quality:** Security: the receiver's key opens this one address, for `POST` only. A caller with only the key gets no further than a stranger at any other address, or with another method. Without the key this address answers 401, also to a phone with the farm's code, and nothing is sent.
- [ ] **Quality:** Security: with the key and a body that makes no sense the answer is 400, and nothing is sent. About another camera than the app's own, nothing is sent either. The log never has the key or a phone's push address.
- [ ] **Quality:** Failure: with the key pair or the database missing or wrong, the answer says that the alert was not sent (5xx), the log says why, and all other pages work.

## Scope

One address in the app that takes a gap from the receiver, and the blind alert's words. It can be tried with `curl` and a made-up key; the receiver itself comes in the seventh ticket.

- **The way in:** the app takes `Authorization: Bearer <redacted> with the key the two already share, the same as the app sends the receiver, compared as the door compares the code. The door stays shut by default: each address the receiver may use is named, and #22 will need one more.
- **An ADR records it**, numbered one above the highest on `main` (PR #165 takes 0007). It adds to ADR 0006 and builds on ADR 0004, which says that the receiver calls the app when pictures stop and when they are back.
- **What the receiver sends** is a gap, in the shape «Natta» already gets: `POST /varsel` with `{"camera": "cam-1", "from": "2027-04-07T00:34:12.000Z", "to": null, "minutes": 10}`. `from` is the last picture's time. `to: null` means that the gap goes on; the ninth ticket adds a `to`.
- The push service is asked to hurry, and to keep the alert for a phone without network.
- **`GLOSSARY.md`** says that an alert always carries a picture. The approved blind alert has none and opens «Fjøset» with the last one, so the entry gets that exception.
- The alert's words go into `docs/design/README.md`, under «Alert». `screens.html` still draws «Ingen bilder på 10 min»; the README says that the words here win.

Until the eighth ticket the app says yes when it has tried every phone, and asked twice, it sends twice.
Debt: the alert names no camera, and the app shows only one. A second camera needs both.

**Out of scope:** noticing the silence (seventh ticket), trying again (eighth), «Bildene er tilbake» (ninth).

About 370 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Picture to match**, for its words only: [the blind alert, drawn](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-lockscreen-blind-after-mobile.png)

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M12, in part.** Blind: «Ingen bilder siden 02:34» / «Grense 10 min uten bilder.» More than 20 hours old, the time has its date. A tap opens «Fjøset». Rejected: «Ingen bilder på 10 min», which is wrong when read an hour later.
- **M13, in part.** The minutes in the alert's body come from the setting.

---

# 7. Fjøsopptakeren: «Varsler» 7: the receiver notices that pictures have stopped, and asks for one alert

Waits for: 5, 6

## Problem

When the camera, the power or the 4G goes down at night, nobody is told. The farmer believes that silence means calm, or goes back to the hourly check.

This is the seventh of ten tickets cut from #20.

## Acceptance criteria

- [ ] When a camera that has sent pictures has sent none for the limit, each phone with alerts on is sent one blind alert within a minute. It is not repeated while the camera stays silent, also when the receiver is restarted meanwhile. A camera that has never sent gives none.
- [ ] When pictures come and then stop again, that is a new alert.
- [ ] When the app does not answer, or answers that the alert was not sent, the receiver asks again every 30 seconds for an hour and then every 15 minutes, until the app says yes or pictures are back.
- [ ] Without the app's address in its settings, the receiver takes pictures and answers as before, and one line in the log at the start says that no alerts are sent. An address that can't be used stops it, with a line that says what to fix.
- [ ] **Quality:** Security: the key goes only to that address. It must be `https:`, or `http:` to 127.0.0.1 for the tests, and a redirect is not followed. The key is never in the log.
- [ ] **Quality:** Insight: the log has one line when an alert is asked for, one when the app has taken it, and one for each try that failed, with why.

## Scope

The watch in the receiver, from the camera's last picture to the alert on the phone. With this the first half of #20 works end to end: the test stops the pictures, and the push service on the machine gets one alert.

- **New setting:** `app = "https://…"` under `[alerts]`, beside `minutes`. `install.sh` writes the section for a new machine and leaves an old settings file alone. `receiver/deploy/README.md` says how the owner adds it.
- **The owner's step** (`human_steps`): update the receiver, add the address of the app in production, and restart it. The address must answer without a login to Vercel.
- **What has been told** is kept in the receiver's SQLite file, so that a restart in a silent night does not repeat the alert.
- **The first look comes a minute after the start**, so that a camera that sends has time to do it when the machine has been down.
- **Why 15 minutes after the first hour:** the app asks the database each time, and Neon's free plan can't be awake all day (ADR 0004).
- `docs/design/README.md` says under «Open» to test, before this alert is built, whether the camera sends when nothing moves. The spec of #1 settled that: the limit is a setting, and the numbers from the farm decide whether 10 minutes holds. This ticket updates that line.

**Known trap** (probed): Python's `urllib` follows a redirect after a `POST` and sends the key on to the new address.

Debt: the camera's pictures of a time when the receiver itself was down are lost, and no alert tells of it. «Natta» shows the gap.

If it grows past 400, the wait of 15 minutes after the first hour moves to the eighth ticket.

**Out of scope:** the message when pictures are back (ninth ticket); an alert when the receiver itself is down; black or fogged pictures.

About 380 changed lines, with tests and docs.

---

# 8. Fjøsopptakeren: «Varsler» 8: a phone that was not reached is tried again, and one that is gone is forgotten

Waits for: 6

## Problem

A push service can be down for some minutes just when the pictures stop. Then one phone is never told, while a second round to all would wake those who were. A phone that has removed the app must not hold it up either.

This is the eighth of ten tickets cut from #20.

## Acceptance criteria

- [ ] When one phone was reached and another was not, the next question from the receiver sends the alert only to the one that was not. Both end with one.
- [ ] The app says yes to the receiver only when every phone with alerts on has been reached or forgotten.
- [ ] A phone the push service says is gone (404 or 410) is forgotten, for a test alert too. The others are not held up, and it is not tried again.
- [ ] A phone that fails in any other way is kept, and tried until it is reached or the receiver stops asking because pictures are back.
- [ ] **Quality:** Insight: the log says for each phone not reached the push service's host and what it answered, and when a phone is forgotten, never its push address.

## Scope

The app remembers, for each phone, which gap it was last told about, and answers the receiver accordingly. The receiver already asks again until it gets a yes (seventh ticket), so nothing changes there. It can be tried by asking the app's address twice with `curl`.

- A test alert that finds its phone gone says «Ikke sendt. Får ikke kontakt med Lammevakt.» as before. When «Varsler» is opened again, M11 (third ticket) decides what it says.

Debt: when a push service takes the alert and its answer is lost, the phone gets it twice. The second takes the first one's place where the phone allows it.

**Side by side:** with the seventh ticket.

**Out of scope:** telling the farmer that another phone was not reached.

About 290 changed lines, with tests and docs.

---

# 9. Fjøsopptakeren: «Varsler» 9: «Bildene er tilbake», with how long they were gone

Waits for: 7, 8

## Problem

After a blind alert the farmer must know when the barn can be seen again. Otherwise he goes on opening the app to look.

This is the ninth of ten tickets cut from #20.

## Acceptance criteria

- [ ] When pictures come again after a gap past the limit, each phone with alerts on is sent one message within a minute: «Bildene er tilbake», with «Borte i 37 min, 02:34–03:11.» A gap shorter than the limit gives none.
- [ ] When the start is more than 20 hours old: «Borte i 52 t 9 min, siden 4. april 20:08.» The duration is the difference between the times as written.
- [ ] A blind alert that has not reached a phone when pictures come is not sent any more. That phone gets only the message that they are back.
- [ ] The message is tried again as the blind alert is, also after a restart of the receiver, and each phone gets it once. It is given up when a new gap passes the limit, or after a day, and then the log says so.
- [ ] On the phone the message takes the blind alert's place and makes a sound again, and a tap opens «Fjøset».

## Scope

The other half of what the receiver tells about a gap: the same question to the app, now with a `to`, the time of the first picture after the gap. The app writes the words.

- Everyone with alerts on gets it, also a phone that never got the blind alert: the words read right alone, and the farmer should know that the barn was out of sight.
- The two get the same tag on the phone, and the same topic at the push service, so that a phone that was without network gets only the last one, where the service supports it.
- QA checks the words, the tag and that sound is asked for. That it sounds on the iPhone belongs to the run at the first farm.

**Known trap:** the clocks go back in October. A duration from the two real times is then an hour more than the difference between the times as written; M12 says what counts.

If it grows past 400, giving up after a day moves to a ticket of its own.

**Out of scope:** a list of earlier gaps («Natta» has them).

About 370 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Picture to match**, for its words only: [pictures are back, drawn](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-lockscreen-back-after-mobile.png)

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M12, in part.** Back: «Bildene er tilbake» / «Borte i 37 min, 02:34–03:11.» When the start carries a date: «Borte i 52 t 9 min, siden 4. april 20:08.» The duration is the difference between the times as written. It takes the blind alert's place where the phone allows it, makes a sound again, and reads right alone. A tap opens «Fjøset».

---

# 10. Fjøsopptakeren: «Varsler» 10: the row on «Fjøset» says whether alerts are on

Waits for: 3, 4, 9

## Problem

The farmer opens «Fjøset», not «Varsler». The state of the alerts must stand where he looks, and there is no way to the page yet.

This is the tenth of ten tickets cut from #20.

## Acceptance criteria

- [ ] «Fjøset» has a row «Varsler» with «På» or «Av», which opens «Varsler». It says «Av» for any reason alerts are not on, by the same rule as the page itself, and nothing until the state is known.
- [ ] The row has the right word when the farmer comes back from having turned alerts on or off.
- [ ] «Se natta», the two marks and the bar over them stand where they stood, in every state of the page.
- [ ] The whole of #20 in one run: alerts turned on from «Fjøset», pictures stop, one alert, a tap opens the page with the last picture and its time, pictures come, one message.
- [ ] **Quality:** Speed: the row adds no question to the receiver or the database beyond the one save at load (third ticket).
- [ ] **Quality:** Access: in every state of the page this ticket adds, nothing scrolls sideways at 195, 320, 390 and 1440 px, everything works with the keyboard, and axe finds no serious or critical problem.

## Scope

The way in to «Varsler», last because the row opens a page that promises two messages and tells an iPhone what to do: those must hold first.

- The POC's README and the verify guide for «Fjøset» get the row, and the README's text about the page says what alerts do.
- Other tickets change «Fjøset» meanwhile (#148, #150, #157). The row keeps its place just above «Tall for 7 dager».

Debt: at 390 × 664 the «Varsler» row is hidden under the marks until the page is scrolled, and at 375 × 667 it is half cut.

**Out of scope:** the number of phones; an alert's history.

About 240 changed lines, with tests and docs.

## Design

**«Egen side»**, approved on #20; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/canvas.html) with every state. The barn is drawn. Where a picture and a match point differ, the match point wins.

**Screens to match**

- Camera sends, alerts off: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-sees-off-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-sees-off-after-desktop.png)
- Camera sends, alerts on: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-sees-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-sees-on-after-desktop.png)
- Blind, alerts on: where a tap lands: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-blind-on-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-blind-on-after-desktop.png)
- No answer: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-silent-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/20/design-2026-12-24T163821Z/varsler-fjoset-silent-after-desktop.png)

**Match points**, numbered as on #20 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`, and add new ones there.

- **M1. The row on «Fjøset».** A way-in link (`lv-btn lv-bare lv-way`), full width, 56 px high, directly above «Tall for 7 dager» with no gap. «Varsler» on the left; on the right a 22 px icon, 6 px, the state (16/600, `text`), then the arrow. On: bell and «På». Off, for any reason: slashed bell and «Av». Nothing stands on the right until the state is known. Never amber. Rejected: the dashed ring for «Av», which means «Vet ikke».
- **M2. What stays still.** «Se natta» stays 407 px from the top at 390 px, and the two marks stay where they are, in every state. At 390 × 844 with safe areas of 59 and 34 px the row is clear of the marks (630–686 px against 742).
- **M11, in part.** «På» follows the same rule here as on «Varsler».
- **M14.** No sideways scrolling at 320 px or at 195 px (390 px at 200 %), nor at 390 and 1440 px, and no serious or critical axe finding in any state.

**Design system.** This ticket adds `lv-state`.
