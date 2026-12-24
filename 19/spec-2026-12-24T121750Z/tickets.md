# The eight tickets proposed for #19

A "yes" on #19 files these word for word. `apply` adds «Part of #19» and «Blocked by».

---

# 1. Fjøsopptakeren: one tap on «Fjøset» marks «Lam født nå» or «Måtte hjelpe»

Waits for: nothing

### Problem

The farmer sees a birth on the camera at 03:12 and has seconds to mark it. Nothing in the app can store a mark, and without marks POC 2 (#3) has no answer key.

This is the first of eight tickets cut from #19.

### Acceptance criteria

- [ ] One tap on «Lam født nå» or «Måtte hjelpe» on «Fjøset» stores one mark with the camera, the kind and the time of the tap, by the receiver's clock once it has answered. The bar above the buttons says «Lam født 03:12», with «Lagrer» until the answer comes and then with the check.
- [ ] A double tap, or a new tap on the same button within 60 seconds, is one mark with the first time. The other button makes a mark of its own.
- [ ] With the page's script held back 3 seconds, neither button looks ready before a tap on it is stored.
- [ ] When a mark is refused or has no answer in 10 seconds, the bar says «Lam født 03:12 er ikke lagret.» and both buttons still work. A new tap on the same button within 60 seconds of the first sends the same mark again, with its first time.
- [ ] **Quality:** Failure: with `DATABASE_URL` missing or wrong, only marking fails. «Fjøset», «Natta» and «Tall for 7 dager» work as before, and the log says why without the database's address or password. Opening «Fjøset» and leaving it open never asks the database.
- [ ] **Quality:** Access: on «Fjøset», nothing scrolls sideways at 195, 320, 390 and 1440 px, no button moves when the bar comes or goes, nothing on the page ends under the buttons or the bar, and the buttons work with the keyboard, last in the tab order, and axe finds no serious or critical problem in any state.

### Scope

The two buttons and the bar on «Fjøset», and the database behind them.

- **A mark** has its camera, its kind, its moment and when it was made. The database allows one mark for each camera, kind and moment, and a second save returns the mark that is there.
- **The answer to a save** carries the mark as the database holds it, with its id. Until the list of marks comes (fifth ticket), that is how tests and QA see what was stored.
- **The camera** is the one in the app's settings (`CAMERA`), set on the server and never sent by the phone. The server takes only the two kinds and a real time.
- **The database** is set up as in Fødselsuret (`pocs/fodselsuret/src/db.server.ts`), copied, not shared (ADR 0001): the app makes its own table, `DATABASE_URL` is Neon's address in production, and `DATABASE_URL=memory` is a database in the server's memory for tests, QA and `pnpm dev`. The two packages get Fødselsuret's exact versions. No agent uses the production address.
- **A mark is saved by a plain server function**, not by an action registry: ADR 0005 is about what changes a lambing.

About 390 changed lines, with tests and docs. If it grows past 400, the 60-second rule moves to the second ticket, and until then a tap is ignored while the same kind is on its way.

**What it does not do yet:** «Angre» (second ticket); «Prøv igjen» in the bar, and more than one mark waiting (fourth); «Merkinger» beside «Se natta» (fifth), so «Se natta» keeps its full width. With the phone on its side the buttons stand at the bottom edge as they do upright, until the third ticket.

**Known traps:**
- The app's `useNewest` already knows how far the receiver's clock is from the phone's.
- On SIGTERM the database in memory keeps the server's process alive for a while (`pocs/fodselsuret/e2e/serve.ts`). `changeCode` in `e2e/barn.ts` waits for the process to end.

The README gets `DATABASE_URL` in «Put it online», and the verify guides get a page about marks.

**Out of scope:** notes on a mark, which ewe it was, exporting marks for training, showing marks in «Natta».

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**, without «Merkinger», «Angre» and «Prøv igjen» in the bar, which come later

- Fjøset, ready: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-desktop.png) · [Safari, 390 × 664](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-safari.png)
- On its way: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-lagrer-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-lagrer-after-desktop.png)
- Stored: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-merket-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-merket-after-desktop.png)
- Not stored: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-desktop.png)
- Today: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-before-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-before-desktop.png)
- Must not happen (M3): [looks ready before a tap works](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-for-klar-after-mobile.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M1. Place.** Fixed at the bottom edge of «Fjøset» (the ten minutes come in the third ticket), over the page, on `bg`: at most 600 px wide, 12 px above and below (and the safe area below), 16 px at the sides, 8 px between. «Måtte hjelpe» on the left, an ordinary button, 16/600; the light one on the right, 17/600. Widths 1 : 1.15, 56 px high. Last in the tab order. Rejected: buttons in the page, which scroll away and move with the words above them.
- **M2, in part. Words.** «Måtte hjelpe» and «Lam født nå», each with its icon from `screens.html` (hand, lamb), 22 px, on the left. At 350 px and narrower the icons go.
- **M3, in part. Not ready.** From the first HTML until a tap works, both buttons are `aria-disabled`, with no surface or shadow and the words in `muted`, in the same place. Not in the sketch, where a tap before the script has loaded was lost. Test: with the script held back 3 seconds, a button never looks ready before a tap on it is stored.
- **M4, in part. What a tap stores.** The kind, the camera and the moment. The moment is the tap's, by the receiver's clock once that has answered, else by the phone's.
- **M5, in part. One mark, not two.** A tap on the same kind within 60 seconds of the last is the same mark, with the first time, while the page is open. The same camera, kind and moment is always one mark: the database holds that rule, and a second save returns the mark that is there. The other kind is a mark of its own. Rejected: ignoring only fast taps, since a slow second tap would make two.
- **M6. Place and look.** `lv-undo` from `components.css`, with `--shadow-lifted`, 16 px from the sides, its lower edge on the upper edge of the buttons' ground, so 12 px above the buttons. At least 56 px high; it grows upwards. A `role="status"`. The page keeps room for it, so no button moves when it comes or goes.
- **M7, in part. On its way, stored.** At once after the tap: «Lam født 03:12», with «Lagrer» in `muted` where «Angre» will come, and the check's room empty. Stored: the check (named «Lagret» for a screen reader) and the same words in the same place. It stays until the next mark or until the page is left. Never «lagret!».
- **M9, in part. Not stored.** After 10 seconds without an answer, or a failure: `lv-undo-failed`, dashed in `edge`, no check, 16 px text: «Lam født 03:12 er ikke lagret.» Never amber. The buttons look and work as before.
- **M10, in part. Room at the bottom.** 168 px and the safe area under «Fjøset» (the sketch has 144), 200 px at 250 px and narrower (text at 200 %), and `scroll-padding-bottom` equal to the room, so what has the keyboard's focus never ends under the bar or the buttons.
- **M11, in part.** The page never asks the database, so that Neon can sleep.
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
- **M24, in part. Add to the design system, don't write in place:** the two buttons fixed at the bottom with room for the bar; the bar for a mark on its way or not stored.

---

# 2. Fjøsopptakeren: «Angre» takes back a mark right after it is made

Waits for: 1

### Problem

Half asleep, the farmer taps the wrong button. A wrong mark is a false birth in the answer key, and today nothing takes it back.

This is the second of eight tickets cut from #19.

### Acceptance criteria

- [ ] «Angre» in the bar takes the stored mark back. The bar goes, no button moves, and the focus is on the heading.
- [ ] When «Angre» fails or has no answer in 10 seconds, the bar says «Lam født 03:12 er ikke angret.» with «Prøv igjen», which takes it back.
- [ ] A tap on a mark button while «Angre» is on its way, or right after, also on the same kind, makes a new mark that stays stored.
- [ ] **Quality:** Failure: taking back a mark that is already gone counts as taken back, so a lost answer and «Prøv igjen» never end in an error, and no other mark is removed.
- [ ] **Quality:** Access: with the bar in each state, nothing scrolls sideways at 195, 320, 390 and 1440 px, «Angre» and «Prøv igjen» are at least 48 px high and work with the keyboard, and axe finds no serious or critical problem in any state.

### Scope

«Angre» in the bar on «Fjøset», and the server function that removes one mark by its id.

About 200 changed lines, with tests and docs.

**Side by side:** this ticket, the third and the fifth can be built at the same time.

**Out of scope:** removing an older mark (sixth ticket); several marks in one bar (fourth).

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**. There is no picture of a failed «Angre»: it is the same dashed bar, with the words in M8

- Stored, with «Angre»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-merket-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-merket-after-desktop.png)
- The dashed bar with «Prøv igjen»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-desktop.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M5, in part.** A mark being taken back does not count, so a tap while «Angre» is on its way makes a new one. Not in the sketch.
- **M7, in part.** «Angre» stands where «Lagrer» stood, once the mark is stored.
- **M8. «Angre».** The button takes the `control` tone while it waits. Taken back, the bar goes and the focus moves to the heading. No answer: the dashed bar without the check, «Lam født 03:12 er ikke angret.» and «Prøv igjen».
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.

---

# 3. Fjøsopptakeren: mark a birth from its picture, and the buttons with the phone on its side

Waits for: 1

### Problem

The farmer often finds the lamb some time after it was born. «Lam født nå» would then store the wrong time. He can find the right picture in the ten minutes, but can't mark it.

With the phone on its side, the two buttons at the bottom also take height that the picture needs.

This is the third of eight tickets cut from #19.

### Acceptance criteria

- [ ] In the ten minutes, one tap on «Lam født» or «Måtte hjelpe» stores the mark at exactly the time of the picture shown, and the bar says it with seconds, «Lam født 02:24:15».
- [ ] The time under both buttons is the picture asked for, also while that picture is on its way or can't be fetched, and that is the time stored.
- [ ] The same button on the same picture twice is one mark, also after a reload. The other button makes a mark of its own.
- [ ] Until a tap works, and until there is a picture, both buttons look off and a tap stores nothing.
- [ ] With the phone on its side (844 × 390), «Fjøset» and the ten minutes have the picture as high as the screen on the left and the rest in a 264 px column on the right, with the two buttons at the bottom of it. Everything can be reached, and nothing ends under the buttons.
- [ ] **Quality:** Access: in the ten minutes, nothing scrolls sideways at 195, 320, 390 and 1440 px, «Forrige», «Neste» and the slider stand where they stood, and axe finds no serious or critical problem in any state. Opening and stepping ask no more questions than before.

### Scope

The same buttons and bar in the ten minutes, and both pages with the phone on its side.

About 260 changed lines, with tests and docs. If it grows past 400, «Fjøset» with the phone on its side becomes a ticket of its own.

**Side by side:** with the second and the fifth ticket. When this merges after the second, «Angre» works here too.

**Known:** the ten minutes already have the two columns, from `src/styles.css`, for a window in landscape, at most 500 px high and at least 560 wide. The buttons say «Lam født», not «Lam født nå».

**Out of scope:** marks shown in «Natta» or on the slider of the ten minutes; the pictures around a mark (seventh ticket).

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**. «Angre» in them is the second ticket's, «Merkinger» the fifth's

- Ten minutes, ready: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-klar-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-klar-after-desktop.png) · [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-klar-after-liggende.png)
- Marked: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-merket-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-merket-after-desktop.png) · [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-merket-after-liggende.png) · [text at 200 %](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-verst-after-200prosent.png)
- Fjøset on its side: [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-merket-after-liggende.png)
- Today: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-klar-before-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-klar-before-desktop.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M1, in part.** The two buttons fixed at the bottom edge of the ten minutes, as on «Fjøset».
- **M2, in part. Words.** «Måtte hjelpe» and «Lam født» without icons, with the picture's time under each, 14/400, `muted` in the ordinary button and `on-fill` in the light one. The time has seconds, «02:24:15» (the sketch shows «02:24»), and follows the picture asked for, also while that picture is on its way or can't be fetched.
- **M3, in part. Not ready.** As on «Fjøset», and also until there is a picture.
- **M4, in part.** The moment is exactly the picture's time.
- **M5, in part.** The same camera, kind and moment is one mark, also after a reload.
- **M7, in part.** The bar has seconds here, «Lam født 02:24:15» (not in the sketch).
- **M10, in part. Room at the bottom.** 168 px and the safe area under the ten minutes, 200 px at 250 px and narrower, and `scroll-padding-bottom` equal to the room.
- **M22. The phone on its side** (landscape, at most 500 px high, at least 560 wide): «Fjøset» gets the ten minutes' two columns, the picture as high as the screen on the left and 264 px on the right. The two buttons stand at the bottom of the right column, 8 px above and below, without icons. The bar lies over the foot of the picture, 8 px from the edge.
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.

---

# 4. Fjøsopptakeren: a mark that is not stored waits, and is sent again with its own time

Waits for: 2 and 3

### Problem

The barn is on 4G, and the farmer may stand there when the link is down. Twins come minutes apart. After the first ticket the page says that a mark is not stored, but it forgets the first when the second is made.

This is the fourth of eight tickets cut from #19.

### Acceptance criteria

- [ ] Marks that could not be stored wait, each with its own time, and the bar names them: «Lam født 03:12 og Måtte hjelpe 03:14 er ikke lagret.» «Prøv igjen», and any new mark, sends all that wait. Each is then stored once, with its own time.
- [ ] Marks that wait follow the farmer from «Fjøset» to the ten minutes and back, and can be sent from either.
- [ ] When «Fjøset» gets no answer, its own «Prøv igjen» stays, and also sends the marks that wait.
- [ ] Marks stored together share the bar, and «Angre» takes back the last one.
- [ ] In the ten minutes, a tap on the same button and picture while «Angre» is on its way ends with that mark stored.
- [ ] **Quality:** Access: with two marks waiting, at 320 px and at 195 px (text at 200 %), the bar shows all its words, covers nothing at the end of the page and moves no button, and axe finds no serious or critical problem.

### Scope

The marks that wait, on «Fjøset» and in the ten minutes.

About 270 changed lines, with tests and docs.

**How the rules meet:** a new tap on the same button within 60 seconds is still the same mark (M5). It makes no new one, and sends all that wait.

**Known trap:** a save and an «Angre» for the same camera, kind and moment can reach the database in either order. The database then returns the mark that is about to go. So the new save must wait for the answer to «Angre».

**Out of scope:** sending by itself without a tap; the bar on «Merkinger» (sixth ticket).

Debt: a mark that waits is lost when the app is closed or reloaded.

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**

- Not stored: [Fjøset, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-mobile.png) · [Fjøset, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-ikke-lagret-after-desktop.png) · [ten minutes, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-ikke-lagret-after-mobile.png) · [ten minutes, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-ikke-lagret-after-desktop.png)
- No contact and two waiting: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-uten-kontakt-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-uten-kontakt-after-desktop.png)
- Two waiting: [Fjøset, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-verst-after-320.png) · [Fjøset, text at 200 %](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-verst-after-200prosent.png) · [ten minutes, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-ti-verst-after-320.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M5, in part.** A tap while «Angre» is on its way makes a new mark, also for the same picture.
- **M9. Not stored.** After 10 seconds without an answer, or a failure: `lv-undo-failed`, dashed in `edge`, no check, 16 px text: «Lam født 03:12 er ikke lagret.» and «Prøv igjen». Never amber. The buttons look and work as before. The mark keeps its own time, and several can wait: «Lam født 03:12 og Måtte hjelpe 03:14 er ikke lagret.» «Prøv igjen», and any new mark, sends all that wait. Stored together they share the bar, and «Angre» takes back the last one. Marks that wait follow from «Fjøset» to the ten minutes and «Merkinger» while the app is open. Rejected: a new tap in the old one's place, which loses a twin.
- **M10, in part.** The room at the bottom holds a bar of three lines. It has not been tried: measure it.
- **M12. No contact.** «Prøv igjen» in the page and the one in the bar both stay. The one in the page also sends the marks that wait (not in the sketch).
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
- **M24, in part. Add to the design system:** several marks in one bar, waiting and stored.

---

# 5. Fjøsopptakeren: «Merkinger», the list of marks

Waits for: 1

### Problem

A mark is gone from sight when the page is left. The farmer can't see what he has marked, and the owner can't see whether the answer key is right.

This is the fifth of eight tickets cut from #19.

### Acceptance criteria

- [ ] «Merkinger» stands beside «Se natta» on «Fjøset» and opens a page with every mark, newest moment first, under its date, each with its kind and Norwegian time: «Lam født 02:24».
- [ ] Two marks of the same kind in the same minute both show seconds: «Lam født 02:24:15».
- [ ] While it asks, the page says «Henter merkingene»; with no marks «Ingen merkinger ennå» and where they come from; without an answer in 5 seconds «Får ikke kontakt med Lammevakt» and «Prøv igjen», which brings the list.
- [ ] Both ways in can be seen on «Fjøset» without scrolling at 390 × 664, and they and «Tall for 7 dager» stand in the same place with and without an answer from the receiver.
- [ ] **Quality:** Speed: opening «Merkinger» sends one question to the app and one query to the database, and fetches no pictures, also with 60 marks.
- [ ] **Quality:** Access: on «Merkinger» with 60 marks and on «Fjøset», nothing scrolls sideways at 195, 320, 390 and 1440 px, and axe finds no serious or critical problem in any state.

### Scope

The page `/merkinger`, the way in from «Fjøset», and the server function that gives the marks.

About 320 changed lines, with tests and docs. If it grows past 400, seconds for the same minute (M15) move to the sixth ticket.

The page asks when it is opened. It does not ask again by itself, since a new row would move the others.

**What it does not do yet:** «Fjern» (sixth ticket), and the rows are not links and have no «Se 02:14–02:34» until there is a page to open (seventh). The rows have their full height from the start.

**Side by side:** with the second and the third ticket.

**Known:** `.lv-list` in the app's `styles.css` is only the kind «Tall for 7 dager» uses. The tests need many marks: the same server function that saves one can make them.

**Out of scope:** small pictures in the list, a number of marks on «Fjøset».

Debt: the list has no paging; the sketch was tried with 60 marks.

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**, without «Fjern» and «Se 02:14–02:34» in the rows

- Fjøset with both ways in: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-desktop.png) · [Safari, 390 × 664](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-fjoset-klar-after-safari.png)
- Seven marks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-liste-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-liste-after-desktop.png)
- No marks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-tom-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-tom-after-desktop.png)
- No answer: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-uten-kontakt-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-uten-kontakt-after-desktop.png)
- 60 marks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-verst-after-mobile.png) · [320](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-verst-after-320.png) · [text at 200 %](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-verst-after-200prosent.png)
- Must not happen (M15): [three rows that look the same](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-samme-minutt-after-mobile.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M11. The ways in.** «Se natta» and «Merkinger», two equal ordinary buttons side by side, 56 px high, 8 px between, 407 px from the top at 390 px, where «Se natta» stood. Under each other at 250 px and narrower. «Tall for 7 dager» follows right after the room for «Prøv igjen», 571 px from the top, no longer at the bottom edge. Rejected: «Merkinger» as a quiet link above it, which could not be seen at 390 × 664. The page never asks the database, so that Neon can sleep, and shows no number of marks.
- **M13. The list.** Back link «Fjøset»; `h1` «Merkinger», 22/600; then, newest moment first, the date, «7. april», 19/600, 28 px above it, and 10 px under it one `lv-list` per day. No small pictures: each is a full download, and they look alike. The word is the glossary's; rejected: «Merker», which to a sheep farmer are ear tags.
- **M14, in part. A row.** 64 px high, a `line` between rows. On the left the kind's icon, 20 px, 12 px, then «Lam født 02:24», 17/600.
- **M15. The same minute.** When another mark of the same kind has the same minute, both rows show seconds: «Lam født 02:24:15». Not in the sketch.
- **M17. Nothing to list.** Asking: `h2` «Henter merkingene». None: «Ingen merkinger ennå», and under it: `«Lam født nå» og «Måtte hjelpe» på Fjøset kommer hit.` No answer in 5 seconds: «Får ikke kontakt med Lammevakt» and «Prøv igjen», full width. Never amber.
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
- **M24, in part. Add to the design system, don't write in place:** two ways in side by side; a row in the list of marks.

---

# 6. Fjøsopptakeren: «Fjern» removes a mark from the list, and marks that wait show there

Waits for: 4 and 5

### Problem

«Angre» is gone once the page is left. A wrong mark the farmer finds the next morning stays in the answer key.

A mark that waits to be stored is also out of sight on «Merkinger», where he looks for it.

This is the sixth of eight tickets cut from #19.

### Acceptance criteria

- [ ] «Fjern» removes that mark without asking first. The row keeps its place, says «Fjerner» and then «Fjernet», and has «Angre» where «Fjern» stood. After a reload the mark is gone.
- [ ] «Angre» in the row puts the mark back with the same kind and time, also after several others are removed.
- [ ] When there is no answer the row says «Ikke fjernet», or «Fjernet. Ikke angret», with «Prøv igjen», and each row fails and recovers alone.
- [ ] Marks that wait to be stored show in the bar on «Merkinger», and «Prøv igjen» there sends them.
- [ ] **Quality:** Access: on «Merkinger» in each state, nothing scrolls sideways at 195, 320, 390 and 1440 px, no row moves, neither the last row nor what has the keyboard's focus ends under the bar, a screen reader hears what became of «Fjern», and axe finds no serious or critical problem in any state.

### Scope

«Fjern» and «Angre» in each row, and the bar on «Merkinger».

About 240 changed lines, with tests and docs. If it grows past 400, the bar on «Merkinger» becomes a ticket of its own.

A mark that is put back can get a new id: camera, kind and moment are what make it the same mark. The row then leads to the new one.

**Out of scope:** changing a mark's kind or time; removing several at once.

Debt: a mark sent from the bar on «Merkinger» comes into the list the next time the page is opened, so that no row moves.

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**

- One removed: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-fjernet-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-fjernet-after-desktop.png)
- Not removed: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-ikke-fjernet-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-ikke-fjernet-after-desktop.png)
- Must not happen (M10): [the last row under the bar](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-siste-rad-after-mobile.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M9, in part.** Marks that wait follow to «Merkinger» while the app is open.
- **M10, in part. Room at the bottom.** On «Merkinger» the bar stands 12 px from the bottom edge: at least 110 px and the safe area under the page, 200 px at 250 px and narrower, and `scroll-padding-bottom` equal to the room.
- **M14, in part.** On the right in the row «Fjern», text only, 56 px high.
- **M16. «Fjern».** No question first. At once the small line says «Fjerner» and the button is `aria-disabled`, until the answer comes (not in the sketch). Then the row keeps its place until the page is left: icon and name in `muted`, the name in 400, «Fjernet», no link, and «Angre» where «Fjern» stood. «Angrer» while it is put back. No answer: «Ikke fjernet», or «Fjernet. Ikke angret», and «Prøv igjen». Rejected: the row leaving, which moves the others under the finger.
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
- **M24, in part. Add to the design system:** the removed state of a row in the list of marks.

---

# 7. Fjøsopptakeren: a mark opens the pictures from 10 minutes before to 10 minutes after

Waits for: 3 and 5

### Problem

A mark says when, not what was seen. The farmer and the owner need the pictures around it to judge whether the mark is right, and «Natta» only goes 24 hours back.

This is the seventh of eight tickets cut from #19.

### Acceptance criteria

- [ ] Tapping a mark in the list opens the pictures from 10 minutes before to 10 minutes after it, to now when that is sooner, on the picture nearest the mark, with «Bilde 40 av 80» and «7. april, 02:14–02:34». The row says the same range: «Se 02:14–02:34».
- [ ] Every one of those pictures, and no other, can be reached with the slider, «Forrige» and «Neste», which look off and stop at the ends.
- [ ] It works for a mark older than 24 hours, across midnight and in the hour that comes twice when the clocks go back. A reload opens the same mark, and «Merkinger» leads back to the list.
- [ ] A stroke above the slider shows where the mark is, and stays when the thumb moves. There are no mark buttons.
- [ ] **Quality:** Speed: opening a mark sends one question to the app and fetches at most 4 pictures, also with 240 pictures in the range.
- [ ] **Quality:** Access: with the phone upright and on its side (844 × 390), nothing scrolls sideways at 195, 320, 390 and 1440 px, the walk from the list and back works with the keyboard alone, and axe finds no serious or critical problem in any state.

### Scope

The page `/merkinger/<id>`, and the link and the range in each row of the list.

**Where the pictures come from:** the receiver is not changed. The app's server asks it for the whole ten minutes that touch the range, two or three of them side by side, for the mark's own camera, and keeps what is inside. The receiver's answer has its clock, for «now».

Settled by probe: for a mark 5 days old, the receiver's own code gave all 81 pictures within 10 minutes on each side from its answers for ten minutes. Only the picture *before* a ten minutes stops at 24 hours, and this page does not use it.

About 350 changed lines, with tests and docs. The screen is the one the ten minutes already have (`src/routes/natta.$ten.tsx`, `useTen`, `usePicture`). Let it take its list from outside and stay in its file: moving it counts every line twice. If the ticket still grows past 400, the stroke (M19) moves to the eighth.

**What it does not do yet:** no pictures, a list that fails and a mark that is gone get their words in the eighth ticket. Until then the box and the count are empty.

**Out of scope:** going on past the 10 minutes; moving a mark to another picture.

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**

- Opened: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-bilder-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-bilder-after-desktop.png) · [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-bilder-after-liggende.png)
- Moved away from the mark: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-flyttet-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-flyttet-after-desktop.png)
- 226 pictures: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-verst-after-mobile.png) · [text at 200 %](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-verst-after-200prosent.png)
- The rows in the list: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-liste-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-merkinger-liste-after-desktop.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M14, in part.** The icon, «Lam født 02:24» and under it «Se 02:14–02:34», 15 in `muted`, are together the link to the pictures. The range ends at now for a mark younger than 10 minutes, «Se 03:02–03:13» (not in the sketch).
- **M18. The same screen as the ten minutes**, with the pictures from 10 minutes before to 10 after, to now when that is sooner. Back link «Merkinger»; on the right in the header the icon and «Lam født 02:24», 15/600. It opens on the picture nearest the mark. «Bilde 40 av 80» on the left and «7. april, 02:14–02:34» on the right, always with the date. «Forrige» and «Neste» look off at the ends and do not go on past them.
- **M19. The mark on the slider.** A stroke in `text`, 3 × 9 px with round ends, at the top of the slider's box, over the place of the picture nearest the mark. It stays when the thumb moves.
- **M20. No mark buttons here.** Beside «Lam født 02:24» they would ask him to mark the same birth again.
- **M22, in part.** On its side the page has the ten minutes' two columns, without the mark buttons.
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
- **M24, in part. Add to the design system, don't write in place:** the mark's stroke above the slider.

---

# 8. Fjøsopptakeren: a mark without pictures says so, and so does a list that fails

Waits for: 7

### Problem

A mark can stand in a gap: the farmer was in the barn, and the camera sent nothing. An empty page would look like a fault in the app.

This is the eighth of eight tickets cut from #19.

### Acceptance criteria

- [ ] A mark with no pictures from 10 minutes before to 10 minutes after says «Ingen bilder fra 23:48 til 00:08» and its date, without a slider or buttons.
- [ ] When the pictures' list fails or has no answer in 5 seconds, the page says «Får ikke hentet bildene» with «Prøv igjen», which brings them.
- [ ] The address of a mark that is removed or never was says «Merkingen er fjernet», and the way back to «Merkinger» works.
- [ ] **Quality:** Failure: with the receiver stopped the page never says that there are no pictures, only that it can't fetch them.
- [ ] **Quality:** Access: in the three states, upright and on its side, nothing scrolls sideways at 195, 320, 390 and 1440 px, and axe finds no serious or critical problem in any state.

### Scope

The three states where `/merkinger/<id>` has no pictures to show.

About 140 changed lines, with tests and docs. The words and «Prøv igjen» for a list that fails are the ones the ten minutes already have.

**Out of scope:** a link to the nearest picture outside the range.

### Design

**To knapper**, approved on #19; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/canvas.html) with every state. The barn is drawn. Where a screenshot and a match point differ, the match point wins.

**Screens to match**. The two others are not drawn: they have the words in M21, in the places the ten minutes use

- No pictures: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-ingen-after-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/19/design-2026-12-24T114920Z/to-knapper-rundt-ingen-after-desktop.png)

**Match points**, numbered as on #19 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what the page already has.

- **M21. No pictures.** The dashed frame with the barn icon, `h1` «Ingen bilder fra 23:48 til 00:08», 19/600, and «6. april» in `muted`. No slider and no buttons. The list fails: «Får ikke hentet bildene» and «Prøv igjen». The mark is gone: «Merkingen er fjernet».
- **M23.** Norwegian time, whatever the phone is set to. No motion but the press. Targets at least 48 px high. No sideways scrolling at 195, 320, 390 and 1440 px, and no serious or critical axe finding in any state.
