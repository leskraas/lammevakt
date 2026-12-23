# The three tickets of #54, word for word

---

# Fødselsuret 2d-1: see why a step was refused

_Waits for: nothing_

## Problem

Two people with a phone each log on the same ewe. When one is too late, because the other has ended the lambing or logged a newer step, the server refuses the tap. Today the tap then vanishes together with the lambing, or it says only «er ikke lagret» with a «Prøv igjen» that can never help. The farmer believes it was saved, or keeps trying.

This is the first of three tickets cut from #54. It comes first so that a refused lamb is never silent.

## Acceptance criteria

- [ ] When the other phone has ended the lambing, a tap on «Vannblære» turns the lambing into its line «Søye 2388 ferdig 03:15», with this under it: ««Vannblære» 03:16 er ikke lagret. Fødselen er ferdig 03:15.» The only button is «Forkast».
- [ ] A «Ferdig» that was tapped before the other phone's newer step, but reaches the server after it, is refused. The lambing stays in the list with the other phone's step and its clock, and says ««Ferdig» 03:11 er ikke lagret. Siste steg er «Vannblære» 03:12.» The only button is «Forkast». (To see it: tap «Ferdig» on a phone without contact, log «Vannblære» on the other a minute later, then tap «Prøv igjen» with contact.)
- [ ] Both messages stay until «Forkast», also after the list is fetched again and after another lambing is started. Nothing on the server has changed, and the other phone shows the same as before. After «Forkast» the focus is on the lambing, or on its «ferdig» line.
- [ ] A «Ferdig» on a lambing that is already finished is no refusal: it shows the «ferdig» line with the first time, and no message.
- [ ] **Quality:** Security: the answer to a refused step holds the reason as data only (the last step's kind and time). The error's own text stands in the server's log, and never in the answer or on the page. Without the farm's code the same request is answered 401, with no reason in it.

## Scope

The server's reason on every step it refuses, and the message that shows it, for «Vannblære» and «Ferdig» in `pocs/fodselsuret/`. «Lam født» gets the same from 2d-2 by using it.

- **«Ferdig» gets stricter**: today the server accepts one that is older than the other phone's last step. Times are compared by the whole minute, so the same minute is still accepted.
- A refused step doesn't stop the unsaved ones after it: they are sent all the same.
- Steps with different reasons get a frame each. One that can still be saved keeps its own frame with «Prøv igjen».
- A time in the future is still refused without a reason and keeps «Prøv igjen», since it can be saved later.
- A second «Vannblære», when the other phone has logged one, is still shown as logged, without a message.

The run on #54 built all three tickets together, and that build is saved as [a patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/build.patch) on `28d4077`. Take from it what this ticket needs. It is a help, not a rule. Its secret-shaped values were redacted, so a plain `git apply` refuses the whole patch: with `--reject`, 4 parts have to be put in by hand, and code that was added has lost words too, such as `<redacted>()` for `crypto.randomUUID()`.

About 320 changed lines, with tests and docs.

**Out of scope:** «Lam født» (2d-2); a step that waited without contact while the other phone ended the lambing, and that the farmer has not sent again (2d-3): it disappears with its lambing, as today. A refused undo (2e) or time (2g).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens**
- A step not saved, for the frame's look: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-step-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-unsaved-step-after-desktop.png)
- A refused step has no approved picture: M13 has the words. How the last run built it, not approved, and with «Lam født» from 2d-2: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/refused-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/refused-after-desktop.png)

**Match points**
- **M13 Refused by the server** (critic; not in the sketch). Never silent, and it stays until «Forkast», also after a refresh. The frame gives the reason and has only «Forkast», since trying again can't help. A lambing the other phone has finished stays in the list as its «ferdig» line, with the frame under it.
  - Finished: ««Vannblære» 03:16 er ikke lagret. Fødselen er ferdig 03:15.»
  - A newer step on the other phone: ««Ferdig» 03:11 er ikke lagret. Siste steg er «Vannblære» 03:12.»
- **M10** holds as 2c built it: steps in one frame are joined by «og», and the frame stands under the step row.
- **M24 Focus.** Never dropped to the page: after «Forkast» it is on the lambing, or on its «ferdig» line. The button is named with the ewe: «Forkast, Søye 2388».
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **A step, time or undo the server refuses** (design): stays on screen as not saved, with the reason, until «Forkast», because in the sketch it vanished once the other phone had ended the lambing, and the farmer would believe it was saved. Rejected: only refreshing the list. Two-way door.
- **A «Ferdig» tapped before the other phone's last step** (implement): the server refuses it and says which step came last, because the issue says the reasons apply to «Ferdig» too, and ending the lambing would stop a clock that a newer lamb or water bag just started. Rejected: accepting it as today, which ends the lambing at a time before its last step. Two-way door. This replaces what #53 decided: there, a «Ferdig» from before another phone's later step was accepted.

<details><summary>Original input</summary>

Ticket 1 of 3, cut from #54. The original text is kept there.

</details>

---

# Fødselsuret 2d-2: log «Lam født» and see its 1-hour clock

_Waits for: 2d-1_

## Problem

After each lamb the farmer has an hour before the next one should have come, and with twins and triplets it is easy to lose count of both the lambs and the hour. The app can't log a lamb yet, so the last of the three Nortura clocks is missing.

This is the second of three tickets cut from #54. After it, all three Nortura clocks run.

## Acceptance criteria

- [ ] One tap on «Lam født» per lamb, with or without «Vannblære» first. Each tap starts the 1-hour clock again at once: «1 t igjen til 1 time», «0 min siden siste lam», «Grense 1 time». The button shows the number of lambs and the time of the last one. It is the same after a reload and on a second phone.
- [ ] After a lamb, «Vannblære» stays in its place, greyed out, keeps the keyboard focus, and can't be logged. The server refuses it too: a phone that has not seen the lamb yet, and taps «Vannblære», gets the reason: «Siste steg er «Lam født» 03:12.»
- [ ] **Quality:** Failure: with the server stopped, two taps on «Lam født» are shown together as not saved, each with its time, and the old clock runs on. When the server is back, «Prøv igjen» saves both, in order. A lamb that was saved, but whose answer was lost, is one lamb and not two.
- [ ] **Quality:** Failure: a «Lam født» on a lambing the other phone has ended is not saved, and stays under the «ferdig» line with the reason and only «Forkast»: ««Lam født» 03:16 er ikke lagret. Fødselen er ferdig 03:15.»
- [ ] **Quality:** «Lam født» goes through `runAction` and leaves one log row with the action, the actor, the lambing and the time, saved together with the change or not at all. An actor the action does not allow is refused and changes nothing (tested without a browser). Without the farm's code the request is refused.

## Scope

«Lam født» as one more action and one more line in the clock rule, in `pocs/fodselsuret/`. The reasons and their frame are there from 2d-1.

- «Vannblære» is refused once the lambing has a lamb, whatever its time.
- Two lambs look alike, so the list gives each step's key and the page knows a lamb by it. Otherwise a lamb whose answer was lost can't be told from its twin.
- `SEED` can also start lambings with lambs, with or without a water bag.

The run on #54 built all three tickets together, and that build is saved as [a patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/build.patch) on `28d4077`. Take from it what this ticket needs. It is a help, not a rule. Its secret-shaped values were redacted, so a plain `git apply` refuses the whole patch: with `--reject`, 4 parts have to be put in by hand, and code that was added has lost words too, such as `<redacted>()` for `crypto.randomUUID()`.

About 300 changed lines, with tests and docs.

**Out of scope:** naming both lambs in the undo bar (2e); a lamb that waited without contact while the other phone ended the lambing (2d-3).

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens to match** (clock set to 03:12, made-up ewes)
- List, three clocks: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-full-after-desktop.png)
- Right after «Lam født»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-list-lamb-after-desktop.png), without the undo bar
- Two lambs not saved: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-unsaved-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/grenselinja-worst-unsaved-after-desktop.png)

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
- **M13** holds as 2d-1 built it, with the words in criteria 2 and 4.
- **M24 Focus.** Never dropped to the page. The step buttons are named with the ewe: «Lam født, 1 lam 02:24, Søye 2388».
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **A water bag after a lamb** (design): «Vannblære» can't be logged once a lamb is logged; it stays greyed out in its place, because the 1-hour clock runs between lambs, and buttons must not move. Rejected: a water bag clock for each lamb. Two-way door.
- **Tapping a failed step again** (design): «Vannblære» and «Ferdig» try again; «Lam født» adds a lamb, and the undo bar names both, because there is one water bag and one end, but twins are common, and a doubled lamb must be seen to be undone. Rejected: ignoring the second tap, which can lose a lamb. Two-way door.

<details><summary>Original input</summary>

Ticket 2 of 3, cut from #54. The original text is kept there.

</details>

---

# Fødselsuret 2d-3: a step that waited for contact says why it was refused

_Waits for: 2d-1_

## Problem

The barn's connection comes and goes. A farmer taps a step without contact, and the app says «er ikke lagret». Meanwhile the other phone ends the lambing. When contact is back, the lambing leaves the list and takes the unsaved step with it, without a word. The farmer never learns that it was not saved.

This is the last of three tickets cut from #54.

## Acceptance criteria

- [ ] A step is waiting as not saved, and the other phone ends the lambing. When the list is fetched again with contact (the page is shown again), the lambing becomes its «ferdig» line, with the reason under it and only «Forkast»: ««Vannblære» 03:11 er ikke lagret. Fødselen er ferdig 03:15.» The farmer taps nothing to get it. Nothing on the server has changed.
- [ ] A waiting «Ferdig» gets no message: the lambing becomes its «ferdig» line with the first time.
- [ ] A waiting step that had in fact been saved, when only its answer was lost, gets no message either.
- [ ] **Quality:** Failure: if contact is lost again after the list has come and before the reason has, the lambing stays on the screen with its step as not saved, and gets the reason at the next fetch. An unsaved step never leaves the screen without a word, except by «Forkast» or a reload of the page.

## Scope

What the page does with an unsaved step whose lambing is gone from the list, in `pocs/fodselsuret/`. It uses the reason and the frame from 2d-1, and holds for every kind of step the app has.

- The list says only that the lambing is gone, so the page has to ask the server about each waiting step (see Decisions).
- It holds also when the page has been on the code screen in between, as unsaved taps do today.
- Several waiting steps on one lambing share a frame.

The run on #54 built all three tickets together, and that build is saved as [a patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/build.patch) on `28d4077`. Take from it what this ticket needs. It is a help, not a rule. Its secret-shaped values were redacted, so a plain `git apply` refuses the whole patch: with `--reject`, 4 parts have to be put in by hand, and code that was added has lost words too, such as `<redacted>()` for `crypto.randomUUID()`.

About 120 changed lines, with tests and docs.

**Out of scope:** keeping unsaved steps through a reload of the page; sending unsaved steps by itself while the lambing is still going on.

## Design

**Grenselinja**, approved by the owner on #12 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/12/design-2026-12-22T170634Z/canvas.html)). The points below keep their numbers from #12 and hold only what this ticket builds. They win over the pictures, which show all of #12. The match points of #11, called `#11 M…`, hold as the app has them today. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it. The sketch's code is thrown away.

**Screens**
- A refused step has no approved picture: M13 has the words. How the last run built it, not approved, and with «Lam født» from 2d-2: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/refused-after-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/54/implement-2026-12-23T101117Z/refused-after-desktop.png)

**Match points**
- **M13 Refused by the server** (critic; not in the sketch). Never silent, and it stays until «Forkast», also after a refresh. The frame gives the reason and has only «Forkast», since trying again can't help. A lambing the other phone has finished stays in the list as its «ferdig» line, with the frame under it.
  - Finished: ««Vannblære» 03:11 er ikke lagret. Fødselen er ferdig 03:15.»
- **M24 Focus.** Never dropped to the page: when the lambing that has the focus becomes its «ferdig» line, the focus is on that line.
- **M26 Words.** #11 M20 holds. Nothing says what to do. No «hjelp», «ring» or «bør».

## Decisions

- **A step, time or undo the server refuses** (design): stays on screen as not saved, with the reason, until «Forkast», because in the sketch it vanished once the other phone had ended the lambing, and the farmer would believe it was saved. Rejected: only refreshing the list. Two-way door.
- **The reason for a step that waited** (spec): when the lambing of an unsaved step is gone from the list, the page sends the step once more by itself, and shows the server's reason, because the list says only that the lambing is gone, not when it ended or whether the step was saved first, and a finished lambing takes no more steps, so sending it again changes nothing. Rejected: waiting for «Prøv igjen», which leaves a button that can't help; letting the step vanish with its lambing, as today. Two-way door.

<details><summary>Original input</summary>

Ticket 3 of 3, cut from #54. The original text is kept there.

</details>
