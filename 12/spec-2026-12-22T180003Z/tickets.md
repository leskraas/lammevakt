# The eight tickets cut from #12

A "yes" on #12 files these as issues, word for word, in this order. `apply` adds «Part of #12» and «Blocked by» to each.

---

# 1. Fødselsuret 2a: every change goes through one action, with a log

_depends_on: [] · about 260 lines_

## Problem

When a clock has started or stopped wrongly, nobody can tell who did it or when. Today only the farmer's taps change a lambing, but detection should be able to start a clock later, and #12 adds four more kinds of change. Each needs the same rules and the same record, or a wrong clock can't be explained or trusted.

This is the first of eight tickets cut from #12. The farmer sees no difference; the seven after it build on it.

## Acceptance criteria

- [ ] For the farmer, «Fødsel i gang» and «Ferdig» work as before, on two phones: the same clocks, the same «ferdig» line, the same after a reload.
- [ ] **Quality:** A start and a «Ferdig» each go through one `runAction` and leave one log row with the action, the actor `farm`, the lambing and the time (tested without a browser).
- [ ] **Quality:** The change and its log row are saved together or not at all: when the log row can't be written, the lambing is as it was (tested without a browser).
- [ ] **Quality:** An actor the action does not allow, such as `camera` on «Ferdig», is refused: nothing changes and nothing is logged (tested without a browser).
- [ ] The same start or «Ferdig» sent twice is one change and one log row.

## Scope

The small action registry of ADR 0005 (`docs/adr/0005-one-action-registry.md`) in `pocs/fodselsuret/`, with today's two changes moved into it: named actions with checked input, `runAction` as the only way to run one, and the log.

- The server decides the actor from how the caller got in, never from the input. The only way in now is the farm's code, so both actions allow only `farm`. New requests keep the rule: nothing without the farm's code.
- **Two phones at once:** lock the lambing in a first statement, then check, change and log in a second one, in the same transaction. The implement run on #12 tried this on Postgres 16: one statement that both locked and checked still saved a step after the other phone's «Ferdig»; two statements refused it. The Neon driver's `transaction()` sends several statements that way but can't run our code between them, so the rule must stand in the SQL. This was not tried against Neon, and the in-memory database has one connection, so the tests can't show the race.
- A database that already has today's tables keeps its rows: what is new is added beside them.
- No new package: a Playwright test with no page can call the server's code on the in-memory database.

About 260 changed lines, with tests and docs.

**Out of scope:** every new step, undo and earlier time (the later tickets); showing the log or the actor on the screen; a chat, MCP, and the camera as a caller.

## Design

Nothing on the screen changes.

- **M27 The action log** has no screen. ADR 0005 says how it works.

## Decisions

- **One action registry** (owner, 2026-12-22): every change goes through one `runAction` with an actor and a log, so detection and a chat can later use the same actions, and only a person can end a lambing. Rejected: plain server functions until detection exists, which leaves the steps logged until then without an actor. ADR 0005.

<details><summary>Original input</summary>

Ticket 1 of 8, cut from #12. The original text is kept there.

</details>

---

# 2. Fødselsuret 2b: log «Vannblære» and see its 30-minute clock

_depends_on: [0] · about 310 lines_

## Problem

Once the water bag has come, the farmer has 30 minutes, not 2 hours. Today the app keeps counting the straining, so it says there is plenty of time when there isn't.

This is the second of eight tickets cut from #12: the first new step, and the rule for which clock runs.

## Acceptance criteria

- [ ] One tap on «Vannblære» on an ongoing lambing puts the water bag clock in the straining clock's place at once: «30 min igjen til 30 min», «0 min siden vannblære», «Grense 30 min». It is the same after a reload and on a second phone.
- [ ] A lambing whose water bag came 24 minutes ago shows «6 min igjen til 30 min». From 30 minutes it shows how far «over 30 min» it is, in amber (checked with seeded lambings).
- [ ] The lambing that reaches its limit first is first in the list, whichever clock it is on. Only a change to a lambing moves it, never time passing.
- [ ] A logged «Vannblære» stays in its place with a check and its time, and can't be logged again. The step can be skipped: «Ferdig» works without it.
- [ ] **Quality:** «Vannblære» goes through `runAction` and leaves one log row with the action, the actor, the lambing and the time, saved together with the change or not at all. An actor the action does not allow is refused and changes nothing (tested without a browser). Without the farm's code the request is refused.

## Scope

«Vannblære» in `pocs/fodselsuret/`, from the button to the database, on the registry from the first ticket.

- **The rule for which clock runs, since when and against which limit lives in one place** and is tested without a browser: #13's alerts read it too. The last step logged decides, in the order the steps were logged, not by comparing seconds. Write it so that «Lam født» (2d) is one more line in it.
- The time saved is the tap's, sent by the phone. The server refuses a time in the future or before the step before it, compared by the whole minute, and refuses any step on a finished lambing.
- Each tap carries a key the phone made, as a start does today, so a step sent twice is one step. 2d needs it: «Lam født» may be logged many times.
- `SEED` can also start lambings with a water bag a given number of minutes ago.
- Until 2c, a tap that fails or is refused does what «Ferdig» does today: nothing is shown as saved, and the old clock runs on.
- `docs/agents/verify/features/fodselsuret.md` and the POC's README get what is new.

About 310 changed lines, with tests and docs.

**Out of scope:** «Lam født» (2d); the «not saved» message (2c); «Angre» (2e); «Endre» and the lambing's page (2f); «Ferdige» (2h).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- Right after «Vannblære»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-step-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-step-after-desktop.png), without the undo bar
- List, three clocks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-desktop.png), for «Binge 3» and the order
- Worst case: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-list-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-list-after-desktop.png)

**Match points**
- **M1 Words.** Number, then «igjen til» or «over» and the limit; the fact on the left, the limit on the right.

  | Last step | Limit | Beside the number | Fact | Limit text | Limit line full at |
  |---|---|---|---|---|---|
  | «Fødsel i gang» | 2 h | «2 timer» | «Pressveer i 2 t 10 min» | «Grense 2–3 timer» | 3 h |
  | «Vannblære» | 30 min | «30 min» | «24 min siden vannblære» | «Grense 30 min» | 45 min |

  The last step alone decides which clock runs, counted from that step's time. Amber as in #11 M6.
- **M2 Order.** The clock that reaches its limit first is first, whatever its kind. Only a change to a lambing reorders the list, never time passing.
- **M4 Step row** (`lv-steps`), 16 px under the limit line: «Vannblære», `control`, 56 px high. In this ticket it is alone and fills the row; 2d puts «Lam født» beside it and 2f adds «Endre». «Ferdig» stays by the name (#11 M12). Nothing in the row moves or disappears when a step is logged.
- **M5 Logged.** «Vannblære»: no surface, `muted`, second line a 16 px check and «02:48». It is inert but keeps keyboard focus. The second line is 14/400 `muted`.
- **M6 A tap.** The clock changes only when the server has answered. Until then that button alone is `pressed`, not the others, and a second tap on it does nothing. The time saved is the tap's, not the answer's.
- **M7 After a step.** The card takes its new place, scrolls into view only if it is out of view, without smooth scroll, and stops clear of the bars at the bottom. It holds the `control` tone for 1.6 s; its step buttons are `pressed` meanwhile, or they would vanish into it. Keep the 600 ms pause (#11 M13): the card has moved under the thumb.
- **M24 Focus.** Never dropped to the page: after a step it is on the lambing. The step button is named with the ewe: «Vannblære, Søye 2388».
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».
- **M28 Design system.** The same PR adds the 14/400 second line in a button to the type table in `docs/design/README.md`.

## Decisions

- **Water bag clock stops at the lamb** (spec): the 30-minute clock runs from «Vannblære» to «Lam født», because Nortura's leaflet counts to the first lamb parts, while `GOAL.md` and the glossary count to the lamb; stopping at the lamb keeps the owner's four buttons and can only alert too early, never too late. Rejected: a fifth button for visible hooves, which is one more tap in the middle of the birth. Two-way door.

<details><summary>Original input</summary>

Ticket 2 of 8, cut from #12. The original text is kept there.

</details>

---

# 3. Fødselsuret 2c: a start or step that isn't saved says so

_depends_on: [1] · about 330 lines_

## Problem

The barn has poor coverage. Today a tap that doesn't get through leaves no trace: the button springs back and the old clock runs on. A farmer who has already put the phone away believes the new clock is running, and trusts a time that isn't there.

This is the third of eight tickets cut from #12.

## Acceptance criteria

- [ ] **Quality:** Failure: with the server stopped, a tap on «Vannblære» or «Ferdig» is shown under that lambing's step row as not saved, with its time and the time the clock still runs from. The old clock runs on, and the new one never shows.
- [ ] **Quality:** Failure: with the server stopped, «Fødsel i gang» gives a card with the name and «Ingen klokke går.», and no clock. The field is empty, so another can be started.
- [ ] When the server is back, «Prøv igjen» saves the change with the time of the first tap. If only the answer was lost, it is not saved twice. «Forkast» removes the message and changes nothing.
- [ ] A new tap on a «Vannblære» or «Ferdig» that failed acts as «Prøv igjen», with the first time.
- [ ] From the first request that fails until one is answered, the bottom bar says «Ingen kontakt siden 03:12», with the time of the last answer. No button moves when it comes or goes.

## Scope

What the farmer sees when a start, «Vannblære» or «Ferdig» doesn't get through, in `pocs/fodselsuret/`.

- «Fødsel i gang» and «Ferdig» now also save the tap's time, sent by the phone, as «Vannblære» does. A time in the future is refused.
- Keep the unsaved taps outside the list component: from 2f they must survive a change of page.
- This replaces #11's rule that the name stays in the field after a failed start, and the tests that check it.
- A step the server refuses gets the same frame until 2d gives it a reason.
- An unsaved tap is lost on a reload, and nothing is sent again by itself. Both are known debts.
- If the build runs well over the estimate, the contact line (criterion 5, M15) is the part to cut out into its own ticket.

About 330 changed lines, with tests and docs.

**Out of scope:** the reason when the server refuses a step, and «Lam født» (2d); an undo or a time that isn't saved (2e, 2g); the message on the lambing's page (2f).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- A step not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-step-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-step-after-desktop.png). The picture has «Lam født»; here it is «Vannblære» or «Ferdig»
- A start not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-start-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-start-after-desktop.png)

**Match points**
- **M10 A step** (`lv-unsaved`, 12 px under the step row, so that card's buttons stay put): ««Vannblære» 03:12 er ikke lagret. Klokka går fortsatt fra 01:02.», «Prøv igjen» (`control`) and «Forkast» (`lv-bare`). The old clock keeps running. «Prøv igjen» keeps the first tap's time. Several failed steps on one lambing share a frame, joined by «og», and are sent in order. If only the answer was lost, the step simply shows as saved.
- **M11 A start** (changes #11 M15). Its own card with the name and ««Fødsel i gang» 03:12 er ikke lagret. Ingen klokke går.», and the same two buttons. It stands where its limit would put it and scrolls into view. The field empties, so another can be started. Not on top as `screens.html` draws it: that pushes every button down.
- **M12 Tapping a failed step again** (critic; not in the sketch). «Vannblære» and «Ferdig» act as «Prøv igjen», with the first time.
- **M15 No contact.** «Ingen kontakt siden 03:12» with a dashed ring, inside the bottom bar above the start field, from the first request that fails until one is answered. The time is the last answer's. Not under the heading as `screens.html` draws it, for the reason in M11.
- **M24 Focus.** Never dropped to the page: after a retry or «Forkast» it is on the lambing, after «Ferdig» on its line.
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **What a step that isn't saved says** (design): what and when, and that the old clock still runs from its own time, because the old clock stays on screen and would otherwise be read as the new one. Rejected: only «ikke lagret»; hiding the clock. Two-way door.
- **Where a failed start and «Ingen kontakt» stand** (design): the start in the list by its limit, the contact line in the bottom bar, because the design system's own rule is that buttons don't move, and on top they push the whole list down. Rejected: their places in screens.html. Two-way door.
- **Tapping a failed step again** (design, the part for this ticket): «Vannblære» and «Ferdig» try again, because there is one water bag and one end. «Lam født» comes in 2d. Two-way door.

<details><summary>Original input</summary>

Ticket 3 of 8, cut from #12. The original text is kept there.

</details>

---

# 4. Fødselsuret 2d: log «Lam født», and see why a step was refused

_depends_on: [2] · about 270 lines_

## Problem

After each lamb the farmer has an hour before the next one should have come, and with twins and triplets it is easy to lose count of both the lambs and the hour. Two people with a phone each also log on the same ewe: when one is too late, the tap must not just vanish.

This is the fourth of eight tickets cut from #12. After it, all three Nortura clocks run.

## Acceptance criteria

- [ ] One tap on «Lam født» per lamb, with or without «Vannblære» first. Each tap starts the 1-hour clock again at once: «1 t igjen til 1 time», «0 min siden siste lam», «Grense 1 time». The button shows the number of lambs and the time of the last one. It is the same after a reload and on a second phone.
- [ ] After a lamb, «Vannblære» stays in its place, greyed out, and can't be logged. The server refuses it too.
- [ ] **Quality:** Failure: with the server stopped, two taps on «Lam født» are shown together as not saved, each with its time, and the old clock runs on. When the server is back, «Prøv igjen» saves both, in order.
- [ ] **Quality:** Failure: a step the server refuses, because the other phone has ended the lambing or logged a newer step, stays on the screen with the reason and only «Forkast», also after the list is fetched again. Nothing is changed.
- [ ] **Quality:** «Lam født» goes through `runAction` and leaves one log row with the action, the actor, the lambing and the time, saved together with the change or not at all. An actor the action does not allow is refused and changes nothing (tested without a browser). Without the farm's code the request is refused.

## Scope

«Lam født» as one more action and one more line in the clock rule, and the server's reason on every step it refuses, in `pocs/fodselsuret/`.

- The refusal carries its reason as data the screen can put into words: finished at a time, or a newer step with its name and time. An error's own text still never reaches the page.
- The reasons apply to every step: «Vannblære», «Lam født» and «Ferdig». A repeated «Ferdig» is no refusal: the lambing is finished, with the first time.
- `SEED` can also start lambings with lambs.

About 270 changed lines, with tests and docs.

**Out of scope:** naming both lambs in the undo bar (2e); a refused undo (2e) or time (2g).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- List, three clocks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-desktop.png)
- Right after «Lam født»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-desktop.png), without the undo bar
- Two lambs not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-unsaved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-unsaved-after-desktop.png)
- A refused step has no picture: M13 has the words.

**Match points**
- **M1 Words.** One more line for the clock rule. The last step alone decides which clock runs, counted from that step's time. Amber as in #11 M6.

  | Last step | Limit | Beside the number | Fact | Limit text | Limit line full at |
  |---|---|---|---|---|---|
  | «Lam født» | 1 h | «1 time» | «48 min siden siste lam» | «Grense 1 time» | 1 h 30 min |

- **M4 Step row** (`lv-steps`): «Vannblære» and «Lam født» side by side, equally wide, `control`, 56 px high, 8 px apart. 2f adds «Endre» at the right. Nothing in the row moves or disappears.
- **M5 Logged.** «Vannblære»: no surface, `muted`, second line a 16 px check and «02:48». After a lamb with no water bag it is `muted` with no second line. Both are inert but keep keyboard focus. «Lam født» stays a button; second line «1 lam, 02:24», the number of lambs and the last one's time. Second lines are 14/400 `muted`.
- **M6, M7** hold for «Lam født» as 2b built them: the clock changes only when the server has answered, a second tap meanwhile does nothing, the time is the tap's, and the 600 ms pause and the 1.6 s tone stay.
- **M10 A step not saved.** Several failed steps on one lambing share a frame, joined by «og», and are sent in order.
- **M12 Tapping a failed step again** (critic; not in the sketch). «Lam født» adds one more lamb and sends both.
- **M13 Refused by the server** (critic; not in the sketch). Never silent, and it stays until «Forkast», also after a refresh. The frame gives the reason and has only «Forkast», since trying again can't help. A lambing the other phone has finished stays in the list as its «ferdig» line, with the frame under it.
  - Finished: ««Lam født» 03:12 er ikke lagret. Fødselen er ferdig 03:15.»
  - A newer step on the other phone: ««Vannblære» 03:11 er ikke lagret. Siste steg er «Lam født» 03:12.»
- **M24 Focus.** Never dropped to the page: after «Forkast» it is on the lambing. The step buttons are named with the ewe: «Lam født, 1 lam 02:24, Søye 2388».
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **A water bag after a lamb** (design): «Vannblære» can't be logged once a lamb is logged; it stays greyed out in its place, because the 1-hour clock runs between lambs, and buttons must not move. Rejected: a water bag clock for each lamb. Two-way door.
- **Tapping a failed step again** (design): «Vannblære» and «Ferdig» try again; «Lam født» adds a lamb, and the undo bar names both, because there is one water bag and one end, but twins are common, and a doubled lamb must be seen to be undone. Rejected: ignoring the second tap, which can lose a lamb. Two-way door.
- **A step, time or undo the server refuses** (design): stays on screen as not saved, with the reason, until «Forkast», because in the sketch it vanished once the other phone had ended the lambing, and the farmer would believe it was saved. Rejected: only refreshing the list. Two-way door.

<details><summary>Original input</summary>

Ticket 4 of 8, cut from #12. The original text is kept there.

</details>

---

# 5. Fødselsuret 2e: «Angre» takes back the last step

_depends_on: [3] · about 300 lines_

## Problem

The farmer taps with wet hands in the middle of a birth, and a tap lands on the wrong button or the wrong ewe. Today that can't be taken back: a wrong «Ferdig» stops a clock the farmer needs, and a wrong step starts one that counts from nothing.

This is the fifth of eight tickets cut from #12.

## Acceptance criteria

- [ ] After every start, step and «Ferdig», a bar names the lambing, the step and its time, with «Angre». One tap takes the step back, and the clock that ran before it runs again from its own start. An undone «Ferdig» puts the lambing back in the list; an undone «Fødsel i gang» takes it out. It is the same on a second phone after a reload.
- [ ] The bar has no timeout: it goes at the next tap on any step or start, or at a reload. After two lambs saved together it names both times, and «Angre» takes back only the last one.
- [ ] **Quality:** Failure: with the server stopped, «Angre» leaves the step and its clock as they are, and the bar says «er ikke angret» with «Prøv igjen».
- [ ] When the other phone has logged a newer step, «Angre» is refused, says so with the reason, and changes nothing.
- [ ] **Quality:** An undo is an action of its own: it goes through `runAction` and leaves one log row with the action, the actor, the lambing and the time, saved together with the change or not at all. An actor the action does not allow is refused and changes nothing (tested without a browser). The log rows from before stay as they were. The same undo sent twice takes back one step.

## Scope

One undo action and the bar on the list, in `pocs/fodselsuret/`.

- An undo names the step it takes back, so that a repeat, or a newer step on the other phone, can never take back another one.
- A start that has been undone stays undone if the same start is sent again.
- Only the last step can be undone.
- The bar lies over the list, above the start field: what has the focus must never be hidden behind it, as today's test checks for the start bar.

About 300 changed lines, with tests and docs.

**Out of scope:** undo on the lambing's page (2f) and on an old finished lambing (2h); undoing more than the last step.

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- After «Vannblære»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-step-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-step-after-desktop.png)
- After «Lam født»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-desktop.png)
- After «Ferdig»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-ferdig-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-ferdig-after-desktop.png)
- An undo not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-undo-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-undo-after-desktop.png)

**Match points**
- **M8 Undo bar** (`lv-undo`), over the list, 12 px above the start field: check, «Søye 2417: Vannblære 03:12», «Angre». The same form for «Fødsel i gang», «Lam født» and «Ferdig». A step and its time never split over two lines; a long name wraps. No timeout: it goes at the next tap on any step or start, or a reload. After «Angre» it goes, and the card shows the clock before, from its own start, with the 1.6 s tone.
- **M12 Two lambs sent together.** The undo bar names both, «Søye 2417: Lam født 03:12 og 03:14». «Angre» takes the last one back, and the bar stays with the one before it.
- **M13 An undo the server refuses** (critic; not in the sketch). Never silent, and it stays until «Forkast», also after a refresh: «Søye 2417: Vannblære 03:12 er ikke angret. Siste steg er «Lam født» 03:14.» It has only «Forkast», since trying again can't help.
- **M14 An undo that didn't get through.** The bar gets a 1 px dashed `edge` border and no check: «Søye 2417: Vannblære 03:12 er ikke angret.» and «Prøv igjen».
- **M21 Undoing «Fødsel i gang»** is allowed from the bar. The lambing leaves the list.
- **M24 Focus.** Never dropped to the page: after «Angre» it is on the lambing, or on the h1 when the lambing left the list.
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».
- **M28 Design system.** The same PR adds the dashed undo bar to `docs/design/components.css`.

## Decisions

- **Late and wrong taps** (spec): each step can be set to an earlier time, and the last one can be undone, because the farmer's hands are on the ewe when it happens, and a clock that starts late alerts late. Rejected: counting only from the tap, which is simpler but gives wrong alerts and wrong times for detection. Two-way door.
- **How long «Angre» shows** (design): until the next tap or a reload, and after that on the lambing's page, because the farmer's hands are on the ewe, so a timeout would run out unseen. Rejected: a bar that goes after some seconds. Two-way door.
- **Undoing «Fødsel i gang»** (design): allowed, and the lambing leaves the list, because it is a step like the others, and a start by mistake would otherwise have to be ended and be kept as a lambing. Rejected: undo only from the second step on. Two-way door.
- **A step, time or undo the server refuses** (design): stays on screen as not saved, with the reason, until «Forkast», because in the sketch it vanished once the other phone had ended the lambing, and the farmer would believe it was saved. Rejected: only refreshing the list. Two-way door.

<details><summary>Original input</summary>

Ticket 5 of 8, cut from #12. The original text is kept there.

</details>

---

# 6. Fødselsuret 2f: one lambing's page, with its steps and «Angre»

_depends_on: [4] · about 290 lines_

## Problem

The list shows one clock per ewe, not what has happened. A farmer who comes back to the barn, or takes over from someone else, can't see when the water bag came or when each lamb was born. And once the undo bar is gone, a wrong step can't be taken back.

This is the sixth of eight tickets cut from #12.

## Acceptance criteria

- [ ] «Endre» on a lambing opens its page: the same clock as on the list, and every step with its time, with one line per lamb. «I gang» and the phone's own back lead to the list, at the same lambing.
- [ ] The page can always undo the last step, also after a reload when the bar on the list is gone, and the clock before it runs again from its own start. Undoing «Fødsel i gang» leads to the list, and the lambing is gone from it.
- [ ] **Quality:** Speed: moving between the list and a lambing sends no data request (counted in the browser). It works with the server stopped, and unsaved taps are still there.
- [ ] **Quality:** Failure: with the server stopped, an undo on the page changes nothing and says it isn't undone, with «Prøv igjen». A step not saved on the list is shown as not saved here too.

## Scope

The page and the way to it, in `pocs/fodselsuret/`.

- The page has its own address, so the phone's back works. After a reload it shows the same lambing. An address that is no ongoing lambing leads to the list, as every unknown address does today.
- The list and the page share one state. Keep it where it is and let the page be drawn from it: moving it would count every line twice.
- It uses 2e's undo action; no new action.

About 290 changed lines, with tests and docs.

**Out of scope:** setting a time, and «Endre tid» (2g); finished lambings (2h).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- One lambing: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-saved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-saved-after-desktop.png), without «Endre tid» and the time form
- An undo not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-unsaved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-unsaved-after-desktop.png), for the frame in the undo button's place
- Four lambs: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-lambing-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-lambing-after-desktop.png)
- «Endre» on the list: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-desktop.png)

**Match points**
- **M4 «Endre»** is text only, at the right of the step row, and leads to the lambing's page. «Vannblære» and «Lam født» stay equally wide.
- **M10 A step not saved.** The same frame as on the list stands under the clock on the lambing's page.
- **M13 A refused undo** says so with its reason in the undo button's place, with only «Forkast»: ««Vannblære» 03:12 er ikke angret. Siste steg er «Lam født» 03:14.»
- **M14 An undo that didn't get through.** A dashed frame takes the undo button's place, with the same words as the bar and «Prøv igjen».
- **M16 Page.** «I gang» back (chevron, `lv-bare`), name as h1 24/600, the clock as on the list, h2 «Steg» 17/600, one row per step in a `lv-list`: time 600 in a 52 px column, 16 px gap, name. 2g adds «Endre tid» at the right. Rows at least 60 px. Lambs read «Lam født, lam 1». Below, full width, 20 px down: «Angre «Vannblære» 02:48», always the last step. The phone's own back works, and the list returns to the same lambing.
- **M21 Undoing «Fødsel i gang»** is allowed from the page. The lambing leaves the list and the app goes to the list.
- **M24 Focus.** Never dropped to the page: on a new page it is on its h1, back on the list on the same lambing.
- **M25 Moving between pages** asks the server nothing, so it works without contact, and unsaved taps are kept.
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **Design direction** (design): Grenselinja: the steps in a row under each clock on the list, and one page per lambing for times and undo, because the critic drove it with two phones, a blocked network and a stopped server, and criteria 1 to 4 hold; it carries on what the owner approved in #11. Rejected: no other variant was drawn, as the POC phase asks; a sheet for the steps was dropped before drawing, because it covers the other clocks. Two-way door.
- **How long «Angre» shows** (design): until the next tap or a reload, and after that on the lambing's page, because the farmer's hands are on the ewe, so a timeout would run out unseen. Rejected: a bar that goes after some seconds. Two-way door.
- **Undoing «Fødsel i gang»** (design): allowed, and the lambing leaves the list, because it is a step like the others, and a start by mistake would otherwise have to be ended and be kept as a lambing. Rejected: undo only from the second step on. Two-way door.

<details><summary>Original input</summary>

Ticket 6 of 8, cut from #12. The original text is kept there.

</details>

---

# 7. Fødselsuret 2g: set a step to an earlier time

_depends_on: [5] · about 330 lines_

## Problem

The farmer's hands are on the ewe when it happens, so the tap often comes minutes late. The clock then counts from the tap, shows more time than there is, and an alert would come too late.

This is the seventh of eight tickets cut from #12.

## Acceptance criteria

- [ ] A late tap is put right in three taps: «Endre», «−5 min», «Lagre tid». The clock follows at once, and after a reload also on a second phone.
- [ ] Every step of an ongoing lambing can be set with the phone's own time picker, from the step before it to the step after it, or to now. The page says which times are allowed. It works across midnight.
- [ ] A time outside that range is not saved, and the page says which times are allowed. The server refuses it too, and a time in the future, and changes nothing: it never moves the time to the nearest allowed one (tested by sending the request).
- [ ] **Quality:** Failure: with the server stopped, the form stays open with the new time and says it isn't saved and which time still counts. «Prøv igjen» saves it when the server is back.
- [ ] **Quality:** A change of time goes through `runAction` and leaves one log row with the action, the actor, the lambing and the time, saved together with the change or not at all. An actor the action does not allow is refused and changes nothing (tested without a browser).

## Scope

One action that sets a step's time, and the form on the lambing's page, in `pocs/fodselsuret/`.

- The server checks the range against the steps as they are when it saves, so a step logged on the other phone in the meantime counts.
- Times are compared by the whole minute: the same minute as the step before or after is allowed. The steps keep the order they were logged in.
- The allowed range and "the time nearest the step's own" are worked out in one place and tested without a browser, across midnight.
- Nobody has tried the time picker on a real iPhone. That is for the farmer's own phone, not for QA.
- If the build runs well over the estimate, the unsaved and refused times (criterion 4, M19 and M13) are the part to cut out into their own ticket.

About 330 changed lines, with tests and docs.

**Out of scope:** the time of «Ferdig», and every time on a finished lambing: undo «Ferdig» first.

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- Changing a time: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-edit-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-edit-after-desktop.png)
- Refused: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-out-of-range-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-out-of-range-after-desktop.png)
- Saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-saved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-saved-after-desktop.png)
- Not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-unsaved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-lambing-unsaved-after-desktop.png)

**Match points**
- **M13 A time the server refuses** (critic; not in the sketch). Never silent, and it stays until «Forkast»: ««Vannblære» 02:43 er ikke lagret. Må være mellom 02:50 og 03:12.» It has only «Forkast», since trying again can't help.
- **M16 «Endre tid»** at the right of each row in «Steg».
- **M17 Setting a time.** The page opens with the last step's form open, so a late tap takes three taps: «Endre», «−5 min», «Lagre tid». One form at a time; its row says «Lukk». «−5 min» and «−1 min» (48 px) and the phone's own time picker (`type="time"`, 48 px, no icon), then the allowed range 15 `muted`, «Mellom 01:50 og 03:12» (for the first step «Senest 02:48»), then «Lagre tid», full width, 56 px, the page's only light button. The two buttons change only the field. After saving, the form closes, focus goes to «Endre tid» and the clock follows.
- **M18 Allowed times.** From the step before to the step after, or to now; the same minute as either is allowed. An hour and minute means the time nearest the step's own, so it works across midnight. Outside: the field gets a 2 px `text` edge, the range line becomes an icon and «Må være mellom 01:55 og 03:12.» in the same place, and «Lagre tid» goes `pressed` and does nothing.
- **M19 A time that didn't get through.** The form stays open with the new time. A dashed frame replaces the range line: ««Vannblære» 02:43 er ikke lagret. Tiden er fortsatt 02:48.», and the light button says «Prøv igjen».
- **M20 The server refuses too** (critic). A time in the future, or outside M18's range, is refused and changes nothing. It is never moved to the nearest allowed one, as the sketch did.
- **M24 Focus.** Never dropped to the page: after saving it is on the row's «Endre tid».
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».
- **M28 Design system.** The same PR adds the time form to `docs/design/components.css`.

## Decisions

- **Late and wrong taps** (spec): each step can be set to an earlier time, and the last one can be undone, because the farmer's hands are on the ewe when it happens, and a clock that starts late alerts late. Rejected: counting only from the tap, which is simpler but gives wrong alerts and wrong times for detection. Two-way door.
- **Setting an earlier time** (design): «Endre» opens the lambing with the last step ready to change, with «−5 min», «−1 min» and the phone's own time picker, because the last step is the one most often tapped late, and this makes it three taps. Rejected: all steps closed, one more tap; a text field, since the phone's number pad has no colon. Two-way door.
- **The time of «Ferdig»** (design): it can't be changed; undo «Ferdig» to change earlier steps, because the scope leaves out editing a finished lambing, and no clock counts from it. Rejected: «Endre tid» on a finished lambing, as the design system's example draws it. Two-way door.
- **A step, time or undo the server refuses** (design): stays on screen as not saved, with the reason, until «Forkast», because in the sketch it vanished once the other phone had ended the lambing, and the farmer would believe it was saved. Rejected: only refreshing the list. Two-way door.

<details><summary>Original input</summary>

Ticket 7 of 8, cut from #12. The original text is kept there.

</details>

---

# 8. Fødselsuret 2h: see the finished lambings

_depends_on: [5] · about 280 lines_

## Problem

When a lambing is finished it disappears, and its times with it. In the morning the farmer can't see how the night went or how many lambs a ewe had, and a wrong «Ferdig» found later can't be taken back.

This is the last of eight tickets cut from #12. It doesn't wait for 2g.

## Acceptance criteria

- [ ] «Ferdige» is always in the list's header and opens the finished lambings, newest first, each with its date, start and end time and number of lambs. With none finished it says «Ingen ferdige fødsler ennå.»
- [ ] A finished lambing opens from there, and from its «ferdig» line on the list. It shows the time of every step with one line per lamb, the number of lambs and how long it took. No time can be changed there.
- [ ] «Angre «Ferdig»» on a finished lambing, also an old one, puts it back among the ongoing ones, and its clock runs from its own start.
- [ ] **Quality:** Speed: moving between the list, «Ferdige» and a lambing sends no data request (counted in the browser).

## Scope

The two pages in `pocs/fodselsuret/`, on the page from 2f and 2e's undo action.

- The finished lambings come with the list in one answer, so the pages work without contact. One season at one farm is small enough for that.
- Without the farm's code, no answer holds a finished lambing either.
- When an undo here fails or is refused, it says so as on 2f's page.
- `SEED` can also give finished lambings.

About 280 changed lines, with tests and docs.

**Out of scope:** editing or deleting a finished lambing beyond undoing «Ferdig»; history across seasons; searching.

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- «Ferdige»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-ferdige-full-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-ferdige-full-after-desktop.png)
- «Ferdige», empty: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-ferdige-empty-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-ferdige-empty-after-desktop.png)
- A finished lambing: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-finished-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-finished-after-desktop.png)
- The header, and an empty list: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-empty-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-empty-after-desktop.png)
- The «ferdig» line: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-ferdig-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-ferdig-after-desktop.png)

**Match points**
- **M3 Header.** «Ferdige» (`lv-bare`, 16/600) to the right of the count, always there, also with nothing finished.
- **M9 After «Ferdig»** (changes #11 M12). The line «Søye 2388 ferdig 03:12» opens the lambing, with a chevron at the right.
- **M22 «Ferdige».** Back «I gang», h1 24/600, newest first in one `lv-list`, rows at least 72 px: name 600, «5. april, 11:31–14:34» 15 `muted` under it, «2 lam» and a chevron at the right. Nothing about lambs when none was logged. Empty: «Ingen ferdige fødsler ennå.»
- **M23 A finished lambing.** Back «Ferdige», «2 lam» as the number with «på 3 t 3 min», the date 15 `muted`, «Steg» with every time, «Angre «Ferdig» 14:34». No lamb logged: the duration is the number, with «fra start til ferdig». No «Endre tid», though `screens.html` draws it: editing a finished lambing is out of scope. Undo «Ferdig» first; the page then becomes M16.
- **M24 Focus.** Never dropped to the page: on a new page it is on its h1, after an undo on the lambing.
- **M25 Moving between pages** asks the server nothing, so it works without contact, and unsaved taps are kept.
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **The time of «Ferdig»** (design): it can't be changed; undo «Ferdig» to change earlier steps, because the scope leaves out editing a finished lambing, and no clock counts from it. Rejected: «Endre tid» on a finished lambing, as the design system's example draws it. Two-way door.

<details><summary>Original input</summary>

Ticket 8 of 8, cut from #12. The original text is kept there.

</details>
