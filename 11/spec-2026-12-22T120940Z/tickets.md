# Tickets for #11, in order

Not filed yet: a "yes" on #11 files them.

---

# Fødselsuret 1a: open the app with the farm's code

Waits for: nothing.

## Problem

Fødselsuret will be on the open internet, and only the farm may see or start its lambings. The farmer opens it at night with wet hands, so getting in must be something they do once per phone, not every time.

This is the first half of #11: the app itself and the farm's code. No lambing can be started yet.

## Acceptance criteria

- [ ] On a phone (390 px wide) the farmer types the farm's code, taps «Åpne» and sees «Ingen fødsler i gang». After a reload it says the same, and the code isn't asked for again.
- [ ] A wrong code opens nothing: the screen says «Feil kode. Prøv igjen.», what was typed stays, and the field has focus. The right code then opens the app.
- [ ] **Quality:** Security: without the farm's code, every page shows only the code screen and no request opens the list (checked with a request that has no session, and one with a made-up session).
- [ ] **Quality:** Failure: when the server can't answer, the page says «Ingen kontakt.» with «Prøv igjen», and neither the page source nor any response holds the server's error text, which is in the server's log (checked with the server started with a farm code that is too short).

## Scope

A new app in `pocs/fodselsuret/` on the ADR 0002 stack (TanStack Start on Vercel), with exact package versions, a `check` script that `scripts/check-pocs.sh` runs, a README in the shape `pocs/README.md` asks for, and one test that drives the flow above in a phone-sized browser. It shares no code or data with `fjosopptakeren` (ADR 0001). Screens are Norwegian. About 350 lines.

- No database yet: nothing is stored but the phone's own session.
- After the code, the page is the heading «Ingen fødsler i gang» and nothing more. The start bar and the line that points to it come with the next ticket, so the page never points to a button that isn't there.
- It runs locally and in QA with no account or key, with a made-up farm code in the test setup. The server refuses to run with a farm code under 10 characters.
- `vercel.json` turns off deployments for the factory's branches, as `docs/agents/factory.md` says.
- How QA starts and drives it goes in its own file, `docs/agents/verify/features/fodselsuret.md`, because `fjosopptakeren` writes to the same folder at the same time.
- The Vercel project and the farm code are the owner's to create; the build lists them as steps for a human.

**Reuse:** the run that measured #11 built all of it, and its `pnpm check` passed. Take this ticket's part of [the patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/fodselsuret.patch.txt), which has no lockfile and was made against `d098d9d`. Publishing blanked some harmless text in it, marked `<redacted>`; write these again by hand: the cookie's name, the line that reads the farm code, the 12-second timeout on requests from the page, and the line in the test that drops the cookie header. It also has the bug behind the last criterion.

**Out of scope:** the database, starting, showing and ending a lambing, and the clock (the next ticket); a limit on attempts at the code; everything #11 leaves out.

## Design

**Grenselinja**, approved by the owner on #11, with the values of the design system, [`docs/design/README.md`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md), which wins over any sketch. Copy what is used from `tokens.css` and `components.css` into the app; never import from that folder.

[Sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja.html) (download and open; code `lam-eksempel`; `?flow=1&view=code`, and `&band=0` hides the sketch's own controls).

**Screens to match**
- Code, first time: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-code-mobile.png); wrong code: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-code-error-mobile.png)
- After the code: the heading in [the empty list, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-empty-mobile.png). Its muted line and the bar at the bottom belong to the next ticket.

As built in the measuring run: [code](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/code-mobile.png), [wrong code](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/code-error-mobile.png).

**Match points**, numbered as on #11. Use the parts that apply to these screens; the rest come with the next ticket.

- **M1 Colours.** Dark only, from `tokens.css`. Ground, bottom bar and `theme-color` `bg` `#111412`; a lambing `raised` `#1a1f1b`; field edge `edge` `#737d74`; text `text` `#eef1ec`; muted `muted` `#aab3aa`; bar track `track` `#39413a`; bar fill `run` `#c3ccc2`; past the limit `past` `#ffb43d`; a new lambing's tint `control` `#2b332c`. The main button is `lv-main`: gradient `#e4ebe2` to `#d6dfd4`, `#111412` text. Amber means only "past the limit". No red, no green.
- **M2 Type.** System font, tabular figures. Big number 48/600, tracking -0.035em; its units «t» and «min» 22/600, -0.015em; the words beside it 19/400, -0.01em; heading 22/600, -0.015em; name 19/600, -0.01em; body and fields 17/400, line height 1.35; buttons 16/600, main button 17/600; facts and start time 15/400. No input under 16 px.
- **M3 Column.** One column, max 600 px with 16 px side padding, centred at 1440. The header is 52 px high.
- **M4 Heading.** The h1 is the count, in this ticket always «Ingen fødsler i gang». The app name «Fødselsuret» shows only on the code screen and in the page title.
- **M17 Code screen.** «Fødselsuret» 28/600, -0.01em, no logo; label «Gårdskode» 17/600; a plain-text field without auto-capitals or autocorrect; the hint «Du skriver den bare én gang på denne telefonen.» 15 muted; and a full-width light button «Åpne». At most 390 px wide. Wrong code: a 2 px `text` edge, an icon and «Feil kode. Prøv igjen.» in place of the hint; what was typed stays and the field has focus.
- **M19 Controls.** 12 px corners, at least 48 px high. Buttons have no border; fields have a 1 px `edge` border. A press turns the button `pressed` (main button `#b9c4b7`) and scales it to 0.98 in 120 ms. Hover only with a real pointer. Focus ring 3 px `text`, 2 px out. Nothing else moves.
- **No contact** (not drawn): «Ingen kontakt.» as body text and a full-width light button «Prøv igjen», in the code screen's column.

## Decisions

- **Who can open the app** (spec): one shared code for the farm, typed once per phone and remembered, because the app is on the open internet and a stranger's tap could wake Mads, while accounts add nothing with one farm. Rejected: accounts with login, and a secret link, which leaks when it is shared. Two-way door.
- **Theme** (design): dark only, because the app is used at night, in a dark barn or in bed. Rejected: following the phone's light or dark setting, which doubles the look to check in a POC. Two-way door.
- **Sketch or design system** (design): the design system's sizes, surfaces, buttons and corners, with Grenselinja's content, order, words and flow, because the owner merged docs/design/ in #24, which says it wins over earlier sketches and names these changes for #11, one minute before approving the sketch. Rejected: building the first sketch's values, which would break a rule in the repo and be redone. Two-way door.
- **What the page says when the server fails** (spec): «Ingen kontakt.» with «Prøv igjen», and the error text only in the server's log, because the measured build put the server's error text in the page source, and once there is a database that text can say how it is set up. Rejected: leaving it as a debt, which is not open to us because security holds in the POC phase too. Two-way door.

<details><summary>Original input</summary>

First of two tickets cut from #11. The original text is kept there.

</details>

---

# Fødselsuret 1b: start a lambing, see its clock, end it

Waits for: 1a.

## Problem

At night the farmer has to remember when each ewe started lambing, often for several at once and with little sleep. The Nortura limit for straining is about exactly that time. Today nothing keeps it for them.

This is the second half of #11: the lambings and their clock, in the app the farm's code already opens.

## Acceptance criteria

- [ ] On a phone (390 px wide) the farmer starts a lambing with «Fødsel i gang» for a ewe or pen they can name. After a reload the lambing is still there and the code isn't asked for again.
- [ ] Several lambings run at once, and a second phone that opens the app with the code shows the same ones.
- [ ] Each ongoing lambing shows that the straining clock runs, how long it has gone on, and the time left to 2 hours or how far past it is, with the limit given as «2–3 timer» (checked with a lambing seeded to have started 2 h 10 min ago). It states the time and the limit, never what the farmer should do.
- [ ] «Ferdig» ends the lambing: it is no longer among the ongoing ones, on either phone, after a reload.
- [ ] **Quality:** Security: without the farm's code, every page and request gives no lambing data and changes nothing (checked by sending the requests that list, start and end a lambing with no session).

## Scope

The lambings in `pocs/fodselsuret/`, from the phone to the database (Neon, ADR 0002), with exact package versions. The POC's one test grows to drive the flow above, with two phones. About 370 lines.

- Store each step as its own row with a kind and a time: #12 adds more kinds, and undoes «Ferdig».
- It runs locally and in QA with no account or key: a local database that starts empty, and a way to start it with lambings that began a given number of minutes ago.
- An error from the database never reaches the page, as the first ticket made it.
- `docs/agents/verify/features/fodselsuret.md` and the POC's README get what is new. «Pressveer» goes into `GLOSSARY.md` under straining.
- The Neon database is the owner's to create; the build lists it as a step for a human, to do before this is merged, because without it the app online shows only «Ingen kontakt.».

**Reuse:** the run that measured #11 built all of it, and its `pnpm check` passed. Take this ticket's part of [the patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/fodselsuret.patch.txt), which has no lockfile and was made against `d098d9d`. Publishing blanked some harmless text in it, marked `<redacted>`; write these again by hand: the 8-second timeout on the database call. The rest came with the first ticket.

**Out of scope:** «Vannblære», «Lam født», earlier times, undo, the list of finished lambings and the «not saved» message (#12); every alert (#13); everything #11 leaves out.

## Design

**Grenselinja**, approved by the owner on #11, with the values of the design system, [`docs/design/README.md`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md), which wins over any sketch. Copy what is used from `tokens.css` and `components.css` into the app; never import from that folder. Its `screens.html` shows the whole app: this ticket has no tabs, no «Ferdige», no step buttons and no list of limits.

[Sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja.html) (download and open; code `lam-eksempel`; `?flow=1` for this ticket, `&data=worst`, `&band=0` hides the sketch's own controls).

**Screens to match**
- List, three lambings: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-list-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-list-desktop.png)
- List, empty: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-empty-mobile.png)
- List, a lambing just started: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-started-mobile.png)
- List, right after «Ferdig»: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-done-mobile.png)
- List, worst-case data: [390, tall](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/design-2026-12-22T115505Z/grenselinja-worst-mobile.png)

As built in the measuring run: [three lambings](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/list-mobile.png), [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/list-desktop.png), [empty](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/empty-mobile.png), [just started](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/started-mobile.png), [after «Ferdig»](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/done-mobile.png), [worst case, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/worst-390.png), [320](https://github.com/leskraas/lammevakt/blob/agent-evidence/11/implement-2026-12-22T120532Z/worst-320.png).

**Match points**, numbered as on #11. M17, the code screen, came with the first ticket.

- **M1 Colours.** Dark only, from `tokens.css`. Ground, bottom bar and `theme-color` `bg` `#111412`; a lambing `raised` `#1a1f1b`; field edge `edge` `#737d74`; text `text` `#eef1ec`; muted `muted` `#aab3aa`; bar track `track` `#39413a`; bar fill `run` `#c3ccc2`; past the limit `past` `#ffb43d`; a new lambing's tint `control` `#2b332c`. The main button is `lv-main`: gradient `#e4ebe2` to `#d6dfd4`, `#111412` text. Amber means only "past the limit". No red, no green.
- **M2 Type.** System font, tabular figures. Big number 48/600, tracking -0.035em; its units «t» and «min» 22/600, -0.015em; the words beside it 19/400, -0.01em; heading 22/600, -0.015em; name 19/600, -0.01em; body and fields 17/400, line height 1.35; buttons 16/600, main button 17/600; facts and start time 15/400. No input under 16 px.
- **M3 Column.** One column, max 600 px with 16 px side padding, centred at 1440; the start bar's content lines up with it. Each lambing is its own surface (`lv-lamb`): 18 px corners, 8 px padding above, 16 px at the sides and below, `--shadow-surface`, 12 px between them, no dividers. The header is 52 px high.
- **M4 Heading.** The h1 is the count: «3 fødsler i gang», «1 fødsel i gang», «Ingen fødsler i gang». The app name «Fødselsuret» shows only on the code screen and in the page title.
- **M5 Order in a lambing.** (1) Name as h2, «startet 01:02» muted beside it, «Ferdig» to the right. (2) The big number and its words. (3) «Pressveer i 2 t 10 min» left, «Grense 2–3 timer» right and muted, which drops below when narrow. (4) The bar.
- **M6 The number.** Before the limit: «38 min» + «igjen til 2 timer». From the minute the limit is reached: «0 min», «10 min» + «over 2 timer», number and words both amber; words and colour switch at the same minute. It counts from 2 hours, also after 3. Durations read «45 min», «2 t», «2 t 10 min»: whole minutes rounded down, no seconds. The number never breaks; its words drop below when narrow.
- **M7 The bar** (`lv-limit`). 10 px high, 10 px below the facts, 5 px outer corners, two parts 2:1 with a 4 px gap, so the limit is at the same place on every row. The first part fills light up to 2 hours, the second amber from 2 to 3 hours, then stays full. `aria-hidden`: the text says the same.
- **M8 Order of the list.** By the moment the limit is reached, earliest first. Time passing never changes the order.
- **M9 Start** (`lv-dock`). A bar fixed at the bottom of the list, always visible, on `bg` with no line above it: a field (label and placeholder «Søye eller binge», at most 40 characters) and the page's only light button, «Fødsel i gang». Both 56 px high, 8 px apart, 12 px padding above and below, plus the phone's safe area. Enter starts too.
- **M10 Name is optional.** An empty field gives «Uten navn». The same name may be used twice; the start time tells them apart. Names wrap and are never cut.
- **M11 After a start.** The lambing and its clock appear only when the server has answered; until then the button shows it is busy (`pressed` `#3a443b` background, `text`). Then the field empties, the page jumps to the new lambing without smooth scroll, and its surface holds the `control` tone for 1.6 s, fading out at the end. With reduced motion the tone is still, without the fade. Keyboard focus is kept, never dropped to the page.
- **M12 «Ferdig».** Text only (`lv-bare`), with a check icon, at least 48 px high, by the name and apart from where the steps will come. No confirm. The lambing becomes one muted line in its place, on the ground without a surface, its text lined up with the names: «Søye 2417 ferdig 03:12», at least 72 px high, until the next start or a reload. The count drops at once. Keyboard focus is kept near the line. One save at a time.
- **M13 Taps wait.** Taps on the list are ignored for 600 ms after every answer and every time the list changes, so «Ferdig» can't land on the wrong ewe.
- **M14 The other phone.** The list is fetched when the app is opened and each time it is shown again. No live updates.
- **M15 A save that fails.** No row and no clock; the name stays in the field. A «Ferdig» that isn't saved leaves the lambing and its clock as they were. The message comes in #12.
- **M16 Time.** Worked out from the stored start and the server's time, never counted up on the phone. It turns with the minute and is right the moment the app is shown again. A start more than 20 hours old shows its date: «startet 5. april 00:50».
- **M18 Empty list.** «Skriv søye eller binge nederst, og trykk «Fødsel i gang».», muted.
- **M19 Controls.** 12 px corners, at least 48 px high. Buttons have no border; fields have a 1 px `edge` border. A press turns the button `pressed` (main button `#b9c4b7`) and scales it to 0.98 in 120 ms. Hover only with a real pointer. Focus ring 3 px `text`, 2 px out. Nothing else moves.
- **M20 Words.** Only the time and the limit. Never what to do: no «hjelp», «ring» or «bør». «Pressveer» goes into `GLOSSARY.md` under straining.

## Decisions

- **Which time is the big number** (design): the time left to the limit, or how far past it; the time gone is smaller, on the next line, because with limits of 2 hours, 30 minutes and 1 hour side by side, only the time to the limit shows which runs out first. Rejected: the time gone as the big number, which can't be compared across the clocks. Two-way door.
- **Naming a lambing** (design): optional: without a name it is «Uten navn» with its start time, and a name may be used twice, because one tap must be enough with wet hands at night, and two ewes in one pen can lamb at once. Rejected: a required or unique name, which holds up the clock. Two-way door.
- **Ending a lambing** (design): «Ferdig» sits by the name, takes one tap without a confirm, and leaves a line in its place, because it is away from the steps, and the line and a 600 ms pause stop a double tap from ending the next lambing. Rejected: a confirm, which is one more tap every time; «Ferdig» among the steps, where a missed tap ends the lambing. Two-way door.
- **Theme** (design): dark only, because the app is used at night, in a dark barn or in bed. Rejected: following the phone's light or dark setting, which doubles the look to check in a POC. Two-way door.
- **When a phone gets the other phone's lambings** (design): when the app is opened or shown again, and taps are ignored for 600 ms after the list changes, because it holds the criterion with the least to build, and «Ferdig» can't land on the wrong ewe. Rejected: live updates, which are more to build and move the list under the thumb. Two-way door.
- **A tap that isn't saved, before #12** (design): no row and no clock, and the name stays in the field, because a clock that isn't stored would be trusted and then be gone. Rejected: showing the lambing before the server has answered. Two-way door.
- **Sketch or design system** (design): the design system's sizes, surfaces, buttons and corners, with Grenselinja's content, order, words and flow, because the owner merged docs/design/ in #24, which says it wins over earlier sketches and names these changes for #11, one minute before approving the sketch. Rejected: building the first sketch's values, which would break a rule in the repo and be redone. Two-way door.

<details><summary>Original input</summary>

Second of two tickets cut from #11. The original text is kept there.

</details>
