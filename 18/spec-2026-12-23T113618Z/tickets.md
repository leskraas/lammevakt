# The six tickets proposed for #18

A "yes" on #18 files these word for word. `apply` adds «Part of #18» and «Blocked by».

---

# 1. Fjøsopptakeren: «Natta» shows one picture for each ten minutes of the last day

Waits for: nothing

### Problem

In the morning the farmer and the owner can see only the newest picture. What happened through the night is on the receiver's disk, up to 17,000 pictures a day, and nobody can get to it.

This is the first of six tickets cut from #18. After it, the night can be looked through from a phone.

### Acceptance criteria

- [ ] «Se natta» on Fjøset opens Natta: the last 24 hours, newest first, under dates and hours, with one picture for each ten minutes that has any. It is the first picture in the ten minutes, with its own time: «00:18», not «00:10». Times are Norwegian whatever time zone the phone is in.
- [ ] Every small picture shows whole: a 4:3 or 16:9 picture gets bars, never a crop.
- [ ] The end of the page says where the day starts, «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when the camera is newer than that. While the answer is on its way the page says «Henter natta», and before the camera has ever sent anything «Venter på det første bildet» and «Kameraet har ikke sendt noe ennå.»
- [ ] **Quality:** Speed: with a day of 17,280 pictures, opening Natta asks for the day once, and that answer is under 20 kB.
- [ ] **Quality:** Access: on Natta and on Fjøset, nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

The button on Fjøset, the page Natta with its own address, and the question the receiver must answer for it (ADR 0004, «a period»): what its clock says, the first picture of each ten minutes in the last 24 hours, each with ID and time, and whether anything came before that. The day is counted from the receiver's clock.

About 370 changed lines, with tests and docs. If it grows past 400, move «Første bilde kom» (M10) to the third ticket, which needs the last picture before the day anyway.

**What the page does not do yet:** gaps are not marked (third ticket), the pictures can't be tapped (fourth), and without an answer it goes on saying «Henter natta» (second). Until the second ticket, the browser's own `loading="lazy"` holds back pictures far from the screen; it fetched 84 of 145 in the sketch.

**Known from the run on #18** ([output](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/implement-2026-12-23T112846Z/probe-receiver.txt)):
- The receiver's table needs no new column or index: reading a day of 17,000 rows took 45 ms.
- `received_at` is UTC text of fixed length, so its first 15 characters name the ten minutes. Norway is always whole hours from UTC, so they are the same ten minutes on the farmer's clock.
- The day can start inside a ten minutes, so there can be 145 small pictures.
- Sort by `number`. The times can disagree with it by a moment, so no test should assume that they always rise.
- `askReceiver` puts everything under `/cameras/<camera>/`, and the receiver matches one fixed address pattern without a query string.
- `clockTime` in `src/times.ts` puts a date before times more than 20 hours old; here the time stands alone.
- `e2e/barn.ts` can only upload one picture at a time. This ticket adds a helper that writes many rows and files, which the other five use.

The verify guides cover the new page and the receiver's new question.

**Out of scope:** a line or a count of gaps, and no placeholder for them; tabs; marks; small copies of the pictures.

Debt: the grid fetches full pictures, about 350 kB each by the camera guide's estimate. Small copies need an image library in the receiver.

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [Fjøset, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-fjoset-demo-after-mobile.png) · [Fjøset, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-fjoset-demo-after-desktop.png) · [Fjøset without an answer, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-fjoset-utensvar-after-mobile.png) · [Natta, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-mobile.png) · [Natta, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-desktop.png) · [the whole page, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-hele.png) · [camera new today, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-nytt-after-mobile.png) · [asking, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-henter-after-mobile.png) · [no picture ever, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-forste-after-mobile.png) The gap count, the 24-hour line, the gap rows and «1 hull» in these pictures belong to the third ticket.

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

*Fjøset*
- **M1. The way in.** One ordinary button, «Se natta», full width, 56 px, under the facts. It opens Natta. The facts keep room for two lines (47 px with the 6 px above), so the button stands 407 px from the top at 390 px, with and without an answer. «Prøv igjen» comes 16 px below it, and only without an answer. Nothing else on Fjøset changes.

*Natta*
- **M2. Order.** One column, at most 600 px, 16 px side margin. From the top: back link «Fjøset» with a left chevron (`lv-bare`, 48 px high); `h1` «Natta», 22/600; «Siste døgn til 06:41» in `muted`, 15; the days; the end.
- **M5. Days and hours.** Newest first. A date, «7. april», 19/600, above each day; then the hour, «06», 17/600. 22 px above an hour, 28 above a date, 10 between a date and its first hour, 8 under an hour.
- **M6. One picture for each ten minutes that has any.** The first picture in it, which stays the same as new ones arrive. Under it its own time, 14. Three across, 8 px between, 12 px between rows, 5 px to the time.
- **M7. The small picture is whole.** A 3:2 box with 8 px corners on `raised`, `object-fit: contain`: another shape gets bars, never a crop. Not `lv-thumb`'s 16:9 crop, which can cut away the ewe at the edge.
- **M10. The end.** «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when the camera is newer than that. 15 in `muted`.
- **M11, in part.** The box and the time are there from the start, so nothing moves when a picture arrives.
- **M12, in part.** Asking: `h2` «Henter natta». No picture ever: «Venter på det første bildet» and «Kameraet har ikke sendt noe ennå.»

*Everywhere*
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.
- **M21. Add to the design system, don't write in place:** the 3:2 small picture.

---

# 2. Fjøsopptakeren: «Natta» holds on a weak link: near pictures only, «Prøv igjen», and a fresh day

Waits for: 1

### Problem

The farmer opens Natta over 4G, half asleep. Then the page must not fetch a whole day of pictures, must not stand on «Henter natta» forever when nobody answers, and must not show last evening's list as if it were now.

This is the second of six tickets cut from #18.

### Acceptance criteria

- [ ] **Quality:** Speed: with a day of 17,280 pictures, opening Natta at 390 × 844 fetches at most 30 of the 145 small pictures, and scrolling fetches the next ones before they are on the screen.
- [ ] A small picture that can't be fetched becomes a dashed box with its time, and nothing around it moves.
- [ ] When the receiver has not answered in 5 seconds, Natta says «Får ikke kontakt med Lammevakt» with «Prøv igjen», never in amber. A tap asks again, and when the day comes the focus is on the heading «Natta».
- [ ] When the phone is taken up again, Natta asks once and shows the new day with the new time in «Siste døgn til …». It never asks while he looks. When that question gets no answer, the list stays with its old «til …».
- [ ] **Quality:** Access: in each of these states, nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

Natta only; the receiver does not change. «Prøv igjen» exists on Fjøset, with its busy look and its focus rule: move it to a place both pages use instead of writing a second one.

About 240 changed lines, with tests and docs. The budgets in `docs/agents/verify/README.md` get a line for Natta: questions and small pictures on opening.

**Side by side:** this ticket, the third and the fourth can be built at the same time. If the fourth is merged first, the dashed box still opens its ten minutes.

**Out of scope:** Natta renewing itself while it stays open; the ten minutes.

Debt: a quick scroll through the whole day fetches all 145 pictures.
Debt: Natta left open does not renew itself, so «til 06:41» grows old.
Debt: a day that can't be renewed when the phone is taken up again says so only by its old «til …».

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [small pictures fail, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-bildefeil-after-mobile.png) · [no answer, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-utensvar-after-mobile.png) · [asking, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-henter-after-mobile.png) · [a day, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-mobile.png) The gap count, the line and the gap rows belong to the third ticket.

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

- **M7, in part.** A small picture that can't be fetched becomes a dashed box in `edge` with its time, the same size as the picture.
- **M11. Loading.** A small picture is fetched when it is less than 300 px from the screen: with 17,280 pictures, 24 of 145 on opening at 390 × 844. Not `loading="lazy"`, which fetched 84. The box and the time are there from the start, so nothing moves.
- **M12, in part.** No answer in 5 seconds: «Får ikke kontakt med Lammevakt» and «Prøv igjen», full width. Never amber.
- **M13. When it asks.** When it is opened from Fjøset, and when the phone is taken up again. Never while he looks: a new picture would move everything below. «til 06:41» says how fresh it is.
- **M14, in part.** After «Prøv igjen» on Natta the focus goes to the heading.
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.

---

# 3. Fjøsopptakeren: «Natta» shows where pictures were missing

Waits for: 1

### Problem

A calm night and a night the camera was gone look the same when missing pictures are only left out. The farmer and the owner need to see each gap: when it began, when it ended and how long it was.

This is the third of six tickets cut from #18.

### Acceptance criteria

- [ ] Every stretch of more than 10 minutes without pictures is a row between the pictures it lies between: «37 min uten bilder» and «23:41–00:18», the last picture before and the first after. A stretch of 10 minutes or less is no row.
- [ ] A gap going on now stands on top, in amber, with «06:03–nå». A gap that began before the day keeps its true length and gets its date: «5. april 22:10–09:55». When nothing has come for 52 hours, that one row is what Natta shows, with «52 t …».
- [ ] Above the pictures stand the number of gaps, «2 hull over 10 min» or «Ingen hull over 10 min», and a line over the 24 hours where each gap is at its true place. A gap going on now counts, and an hour with gaps says «1 hull».
- [ ] **Quality:** Access: a screen reader gets the line as one label with the count. With 28 gaps, nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

The receiver's answer for the day also gives each gap over 10 minutes: the time of the picture before it, and of the picture after it when there is one, counted from every picture and not only the first of each ten minutes. The last picture before the day counts too. Natta draws them.

About 300 changed lines, with tests and docs. If it grows past 400, the 24-hour line (M4) is the part to take out.

**Known from the run on #18:** one read of the day finds the gaps from today's table, with no new column or index ([output](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/implement-2026-12-23T112846Z/probe-receiver.txt)).

**Side by side:** this ticket, the second and the fourth can be built at the same time.

**Out of scope:** a line that can be tapped; an alert when pictures stop (#20); why the camera was silent.

Debt: Natta left open does not renew itself, so «nå» in a gap grows old.

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [2 gaps, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-mobile.png) · [2 gaps, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-desktop.png) · [scrolled to a gap, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-hull-after-mobile.png) · [a gap going on, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-pagar-after-mobile.png) · [nothing for 52 h, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-ingen-after-mobile.png) · [camera new today, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-nytt-after-mobile.png) · [28 gaps, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-verst-after-mobile.png) · [28 gaps, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-verst-after-320.png)

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

- **M2, in part.** Under the heading: «Siste døgn til 06:41» in `muted` on the left and «2 hull over 10 min» in `text` on the right, both 15; then the line; then the days.
- **M3. The gap count.** «2 hull over 10 min», «Ingen hull over 10 min» when there are none. A gap still going on counts.
- **M4. The 24-hour line.** 10 px high, 14 px under the caption, oldest on the left. Pictures: filled, `run`. A gap: a 2 px dashed line in `edge`. A gap going on now: an open frame, 2 px in `past`. Before the camera's first picture ever: dashed. Hours «12», «18», «00» and «06» under it, 13 in `muted`, at their true places. One label for a screen reader with the count. It can't be tapped.
- **M5, in part.** «1 hull» on the right of the hour in `muted` when it has gaps, and nothing when it has none.
- **M8. A gap is a row between the pictures it lies between**, under the hour it ended in: 1 px dashed `edge`, 12 px corners, at least 56 px high, 16 px text. «**37 min** uten bilder» on the left, «23:41–00:18» in `muted` on the right: the last picture before and the first after. Over 10 minutes only, whole minutes rounded down. One that began before the day keeps its true length and gets its date: «5. april 22:10–09:55». Not a button.
- **M9. A gap going on now** stands on top: «**38 min** uten bilder» and the dashed frame in `past`, «06:03–nå» in `muted`. Nothing else on Natta is amber.
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.
- **M21. Add to the design system, don't write in place:** the 24-hour line, and the amber frame on a gap going on now.

---

# 4. Fjøsopptakeren: a tap on a picture in «Natta» opens its ten minutes

Waits for: 1

### Problem

One small picture for each ten minutes shows when something happened, not what. A lamb is about 8 px wide there. The farmer and the owner need to see every picture from those ten minutes, large, each with its time.

This is the fourth of six tickets cut from #18.

### Acceptance criteria

- [ ] Tapping a picture in Natta opens its ten minutes on that same picture, large and whole, with its time to the second as the heading, «Bilde 17 av 40» and «02:20–02:30». «Forrige» and «Neste» step through every picture, each with its own time, also when two have the same time.
- [ ] Each ten minutes has its own address: a reload opens the same ten minutes, also the hour that comes twice when the clocks go back. An address that is no ten minutes says «Siden finnes ikke».
- [ ] «Natta» and the phone's own back lead to the same place in the list, with the focus on the picture that was opened, however many steps were taken.
- [ ] **Quality:** Speed: opening ten minutes asks the receiver once, for those pictures only, and going back to Natta asks for nothing.
- [ ] **Quality:** Access: the whole walk from Natta and back works with the keyboard alone, nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

The page for ten minutes, the link on each picture in Natta, and the receiver's answer for one ten minutes: every picture in it with ID and time, in the order received. The ten minutes come from the address, so both the app and the receiver take only a real ten minutes and refuse anything else.

- **The address is in UTC**, not «02:20»: that time comes twice when the clocks go back.
- **The ten minutes are always whole**, also when the day in Natta starts inside them.
- The answer also gives the picture before and the picture after, each with ID and time, so the fifth ticket needs no new answer. The one before is given only when it is less than 24 hours old by the receiver's clock.

About 370 changed lines, with tests and docs. If it grows past 400, move the picture before and after to the fifth ticket, where they are used.

**What the page does not do yet:** at the first and the last picture «Forrige» and «Neste» stop, and look off. Until the list is here the count is empty and both buttons look off. A picture not here yet leaves its box empty, never an older picture under a new time. A list that fails leaves the count empty (sixth ticket).

**Known from the run on #18:** the list for ten minutes with 120 pictures is 8 kB and took 40 ms ([output](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/implement-2026-12-23T112846Z/probe-receiver.txt)). `clockTimeWithSeconds` in `src/times.ts` puts a date before times more than 20 hours old; here the time stands alone.

**Side by side:** this ticket, the second and the third can be built at the same time.

**Out of scope:** the slider, going on past the ten minutes and the phone on its side (fifth ticket); marks (#19), and no placeholder for them; playing the pictures as a film.

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [inside, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-mobile.png) · [inside, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-desktop.png) · [newest picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-nyeste-after-mobile.png) · [only one picture, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-verst-after-320.png) · [Natta, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-natta-demo-after-mobile.png) The slider belongs to the fifth ticket. Keep its room empty, so the buttons don't move when it comes.

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

- **M6, in part.** In Natta the whole cell is the link, named «Bilder fra 00:18».
- **M14. Each screen has its own address**, Natta and each ten minutes, so the phone's own back works. Back to Natta lands on the same scroll place, with the focus on the picture that was opened. Stepping adds nothing to the history.
- **M15. Order and content.** Back link «Natta»; the picture across the column in Fjøset's 16:9 box, whole; 16 px; the picture's time with seconds as `h1`, «02:24:01», 48/600 (`min(48px, 20vw)`, for text at 200 %); 6 px; «Bilde 17 av 40» on the left and «02:20–02:30» on the right, 15 in `muted` (the newest ten minutes end at the time of asking, «06:40–06:41»); room for the slider, 48 px high, 12 px above and 4 below; «Forrige» with a left chevron and «Neste» with a right one, two equal ordinary buttons, 56 px, 8 px between. It opens on the picture that was tapped. No marks and no placeholder for them.
  - Step by the picture's ID, never its time: two pictures with the same time would stop «Neste».
- **M16, in part.** A button that leads nowhere keeps its place, without a surface, in `muted`.
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.

---

# 5. Fjøsopptakeren: a slider through the ten minutes, and on into the next

Waits for: 4

### Problem

Ten minutes can hold 120 pictures: too many taps on «Neste» to find a birth. And a birth at 02:29 does not end at 02:30, so stopping there sends the farmer back to the grid.

This is the fifth of six tickets cut from #18.

### Acceptance criteria

- [ ] A slider reaches any picture in the ten minutes in one drag, and with the arrow keys, Home and End. It says «02:24:01, bilde 17 av 40». With one picture it is hidden, and nothing moves.
- [ ] On the last picture «Neste» reads «Til 02:30», the time of the next picture there is, and leads to it. On the first, «Forrige» reads «Til 02:19», or «Til 23:41» across a gap. The count, the range, the slider and the address change with it, and «Natta» is still one step back.
- [ ] With nothing newer, or nothing older in the last 24 hours, the button keeps its place, looks off and does nothing.
- [ ] **Quality:** Failure: when the list takes 2 seconds, two taps on «Neste» are kept and the page moves two pictures when it arrives. Until then the count is empty, never a guess.
- [ ] **Quality:** Access: with the phone on its side (844 × 390) the picture, the time, the slider and both buttons are on the screen without scrolling; nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

The page for ten minutes; the receiver already gives the picture before and the picture after (fourth ticket).

«Forrige» stops at the start of the last 24 hours, by the receiver's clock: the times have no date, so an older picture would look like last night's.

About 300 changed lines, with tests and docs. If it grows past 400, the phone on its side (M19) goes to the sixth ticket.

**Out of scope:** a strip of small pictures; a slow or missing picture and a list that fails (sixth ticket); marks (#19).

Debt: the newest ten minutes don't grow while they are open; opening them again shows what has come.

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [inside, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-mobile.png) · [inside, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-desktop.png) · [last picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-slutt-after-mobile.png) · [first after a gap, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-hull-after-mobile.png) · [newest picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-nyeste-after-mobile.png) · [only one picture, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-verst-after-320.png) · [phone on its side, 844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-liggende.png)

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

- **M15, the slider.** A native range input, 48 px high, 12 px above and 4 below. Track 10 px, `run` up to the thumb and `track` after it; thumb 28 px in `text`. One step is one picture; arrow keys, Home and End work; it says «02:24:01, bilde 17 av 40». With one picture it is hidden and keeps its room.
- **M16. The buttons go on past the ten minutes.** On the last picture «Neste» reads «Til 02:30», the time of the next picture there is; on the first, «Forrige» reads «Til 02:19», or «Til 23:41» across a gap. Count, range and slider change with it. With nothing newer or older the button keeps its place, without a surface, in `muted`. **Taps while the list is on its way are kept**, and the steps are taken when it arrives; until then the count is empty, never a guess. The kept taps are not in the sketch.
- **M14, in part.** Going on into the next ten minutes changes the address but adds nothing to the history.
- **M19. The phone on its side** (landscape, at most 500 px high): the picture fills the height on the left; back link, time, slider and buttons stand in a 264 px column on the right.
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.
- **M21. Add to the design system, don't write in place:** the slider.

---

# 6. Fjøsopptakeren: a slow or missing picture in the ten minutes says so

Waits for: 2 and 5

### Problem

On 4G in a barn, pictures come late or not at all. If the time moves on while an old picture stands, the farmer believes he sees 02:24:46 when he sees 02:24:01. If a list fails without a word, the buttons look ready and do nothing.

This is the last of six tickets cut from #18.

### Acceptance criteria

- [ ] When a picture is slow, the time, the count and the slider follow the finger at once, and the old picture is dimmed and tagged «Henter 02:24:46» until the right one can be drawn. No time ever stands over another picture without that tag.
- [ ] A picture that can't be fetched: a dashed frame takes its place with «Får ikke hentet 02:24:46» and «Prøv igjen» inside, and a tap fetches it. The other pictures can still be stepped to.
- [ ] When the list has not come in 5 seconds, the page says «Får ikke hentet bildene» with «Prøv igjen» where the slider stands. The picture and its time stay, nothing below moves, and «Forrige» and «Neste» look off. A tap that succeeds brings the count, the slider and the buttons back.
- [ ] **Quality:** Speed: stepping forward one picture at a time on a normal link shows each picture without the tag, because the next two are already here. Each picture is downloaded once, and a drag across the slider fetches only where the finger rests.
- [ ] **Quality:** Access: in each of these states, nothing scrolls sideways at 195, 320 and 390 px, and axe finds no serious or critical problem.

### Scope

The page for ten minutes only; the receiver does not change. It covers the list on opening and the list for the next or previous ten minutes. Use the «Prøv igjen» that Fjøset and Natta share after the second ticket.

About 250 changed lines, with tests and docs. The budgets in `docs/agents/verify/README.md` get a line for the ten minutes: one question, and one download of each picture.

None of this is in the sketch as it should be: the match points win. The critic's [screenshot of the list that fails](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/worst-ti-listefeil-mobile.png) shows what must not happen.

**Out of scope:** pictures kept on the phone for use without contact; a new try by itself.

### Design

**Ti og ti**, approved on #18; nothing here needs a new drawing. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/sketch.html) (download it and open it with `?s=<state>&v=<fjoset|natta|ti>&t=<HH:MM:SS>`; the states are listed at the top of the file). Where the sketch and the match points differ, the match points win. The barn and every picture are drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [slow picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-treg-after-mobile.png) · [inside, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-mobile.png) · [phone on its side, 844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/18/design-2026-12-23T111724Z/ti-og-ti-ti-demo-after-liggende.png)

**Match points**, numbered as on #18 and holding only what this ticket builds. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's, or what Fjøset already has.

- **M17. A slow or missing picture.** The time, the count and the slider follow the finger at once. The next two and the previous picture are fetched ahead. While dragging, a picture is fetched after 120 ms at rest. Until the right picture can be drawn, the old one is dimmed (`brightness(.38)`) and tagged «Henter 02:24:46». One that can't be fetched: the dashed frame takes the picture's place, with the barn icon, «Får ikke hentet 02:24:46» under it and «Prøv igjen» inside. No tag over the frame's corner.
- **M18. The list for the ten minutes fails** (no answer in 5 seconds): «Får ikke hentet bildene» where the count stands and «Prøv igjen», full width and 56 px, where the slider stands, so nothing below moves. The picture and its time stay. «Forrige» and «Neste» look off, as at the ends in M16: no button looks ready and does nothing.
- **M20.** Norwegian time, whatever the phone is set to. No motion but the press (120 ms, scale .98), and none with reduced motion. Targets at least 48 px high.
