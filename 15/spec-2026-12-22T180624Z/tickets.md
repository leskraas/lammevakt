# The three tickets cut from #15

What a "yes" on #15 files, word for word. `apply` adds «Part of #15» and «Blocked by» at the end of each.

---

# 1. Fjøsopptakeren: the page shows the newest picture and when it came

Waits for: nothing

## Problem

The farmer has no page that shows what the barn looks like now. The receiver has the pictures, but only a program with its key can ask for them.

This is the first of three tickets cut from #15: the app itself, the newest picture and when it came. The page asks once, when it is opened.

## Acceptance criteria

- [ ] When a camera's picture has arrived by FTP, opening the page shows the newest one, whole, and when it arrived: «Kom 03:12:08», in Norwegian time whatever time zone the phone is in.
- [ ] Before the first picture has arrived, the page says «Venter på det første bildet» and «Kameraet har ikke sendt noe ennå.» While the answer is on its way it says «Henter siste bilde». In neither case is the page blank or the picture broken.
- [ ] **Quality:** Access: at 390 px width, with a picture and before the first one, nothing scrolls sideways and axe finds no serious or critical problem.
- [ ] **Quality:** Security: the receiver's key is in nothing sent to the browser, picture and scripts included, and not in the app's log.

## Scope

The TanStack Start app in `pocs/fjosopptakeren/` with this one page, in Norwegian, and exact package versions (ADR 0002). It asks the receiver on the server's side; the receiver itself is not changed. About 360 lines.

The test foundation from #6 comes with it: Playwright with Chromium at an exact version, run by `scripts/check-pocs.sh fjosopptakeren`; one test on a phone viewport that uploads a generated picture by FTP to a local receiver and finds it on the page; and a guide in `docs/agents/verify/features/` for how QA starts and drives the page. The PR refers to #6, and this ticket's implement run returns "close #6" as a step for a human, because a factory PR closes only its own issue.

**What the page does not do yet:** with a picture, the number row stands empty at its 50 px, because the age comes with the next ticket. A newer picture shows after a reload. When the receiver does not answer, the page goes on saying «Henter siste bilde». No farmer meets this: the app is not put online before the access code (#16), which waits for all of #15.

**Reuse:** the run that measured #15 built all of it, and its check passed. Take this ticket's part of [the draft](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/implement-2026-12-22T175913Z/draft.patch), made on `48caf6b`. The spec run cut it into the three tickets; this part is 361 lines, and it built and passed its test alone (`slice-1.patch`, linked in the spec run's comment on #15). Publishing blanks harmless text in a patch as `<redacted>`; write it again by hand: in `receiver.server.ts` the key is `RECEIVER_KEY`, trimmed, sent as a bearer header with a 5-second `AbortSignal` timeout. No test has been shown red yet: that is this ticket's job.

**Out of scope:** the age, the status in the header and pictures that change by themselves (the second ticket); the 10-minute limit, no answer and «Prøv igjen» (the third); the access code (#16); the timeline; alerts.

## Design

**Ett blikk**, approved by the owner on #15. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/sketch.html) (download it and open it with `?s=<state>`; the states are listed at the top of the file). Where the sketch and `docs/design/README.md` differ, the match points below win. The barn is drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [new picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-mobile.png) · [new picture, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-desktop.png) · [before the first picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-forste-mobile.png) · [asking, no picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-henter-mobile.png). The status in the header, the number and «Grense 10 min» belong to the next ticket.

**Match points**, numbered as on #15; the rest come with the other two tickets. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's.

- **M1. Order and frame.** One column, at most 600 px, centred, ground `bg`, 16 px side margin for text. From the top: header (at least 52 px) with `h1` «Fjøset» on the left; the picture across the whole column; 16 px; the number row; 6 px; the facts. No tabs, no timeline, no marks and no placeholder for them.
- **M2. States**, the parts that apply here.

  | State | Number row | Fact, left | Picture |
  | --- | --- | --- | --- |
  | A picture | empty | «Kom 03:12:08» | clear |
  | No picture ever | «Venter på det første bildet» | «Kameraet har ikke sendt noe ennå.» | dashed frame |
  | Asking | «Henter siste bilde» | none | dashed frame |

- **M3. Times and sentences.** The number row's sentences are `h2`, 19/600. Times are Norwegian, with seconds after «Kom».
- **M4. The picture is whole.** A 16:9 box; the picture fits inside it with `object-fit: contain` and `bg` around it, no crop, no `lv-fade`, no rounded corners. Pinch zoom stays on.
- **M6. Nothing below the number moves.** The number row is at least 50 px high with its text at the bottom, whether it holds a number or a sentence. The dashed frame fills the picture's box with 16 px at each side: 1 px dashed `edge`, 18 px corners, a 56 px barn icon in `muted`.
- **M13. At 320 px and at 200 % text** nothing is cut and nothing scrolls sideways.
- **M14. The page is never blank.** The header and the frame are drawn at once with «Henter siste bilde» while the first answer is on its way.
- **M15. Screen reader.** Alt text: «Siste bilde fra fjøset, 03:12».

**Differs from `docs/design`, on purpose:** no `lv-fade`, and `contain` where `components.css` has `cover`, so no part of the picture is hidden.

**New parts, as classes and not inline:** the dashed first-picture frame and the 50 px number row. No new tokens.

## Decisions

- **The direction for the page** (design): Ett blikk: the picture first, the age right under it, with the critic's fixes, because the critic recommends it: it held 3 of 5 criteria and partly held 2, and both gaps were behaviour and one line of text, not layout. Rejected: number first with a small picture; a full-screen picture with the age on top; a pulsing «live» dot. Two-way door.
- **No fade over the picture** (design): the whole picture is shown, without the design system's fade, because the fade darkens the lowest 28 %, where a lamb can lie. Rejected: the fade, as on the design system's Fjøset screen. Two-way door.

---

# 2. Fjøsopptakeren: the page says how old the picture is and shows new ones by itself

Waits for: ticket 1

## Problem

A picture without its age gives false calm when the camera has stopped. And the farmer should not have to reload the page to see what the barn looks like now.

This is the second of three tickets cut from #15: how old the picture is, and new pictures by themselves.

## Acceptance criteria

- [ ] Beside «Kom 03:12:08» the page says how old the picture is, and the age goes on counting while the page is open: «8 sek siden siste bilde», then «4 min siden siste bilde». The header says «Kameraet sender» while the picture is under 1 minute old, and «Venter» from then on.
- [ ] While the page is open, a new picture replaces the old one within 15 seconds without a reload. Its time and age change with it, with no moment without a picture.
- [ ] A phone whose clock is an hour wrong shows the same age as one whose clock is right.
- [ ] **Quality:** Speed: the open page sends the receiver's question every 5 seconds and no more often, downloads each picture once, and asks at once when it becomes visible again.
- [ ] **Quality:** Access: at 390 px width nothing scrolls sideways and axe finds no serious or critical problem. On a phone on its side (844 × 390) the picture, the age and the facts are all on the screen.

## Scope

The page keeps asking while it is open, and the header, the number row and the right-hand fact get their content. The verify guide gets how QA makes a picture older and the budgets for questions and downloads. About 270 lines.

- **The receiver's clock** is already there: every answer has it in the `Date` header, in whole seconds. The receiver needs no change.
- **What the page does not do yet:** at 10 minutes and more it goes on saying «12 min siden siste bilde» and «Venter», with the picture undimmed. When 12 seconds have passed without an answer, the number row says «Henter siste bilde» and the last picture stays. The next ticket changes both, before the app goes online (#16).

**Reuse:** the run that measured #15 built all of it, and its check passed. Take this ticket's part of [the draft](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/implement-2026-12-22T175913Z/draft.patch), made on `48caf6b`. The spec run cut it into the three tickets; this part is 253 lines, and it built and passed its tests alone on top of the first (`slice-2.patch`, linked in the spec run's comment on #15). The estimate adds tests for the wrong clock and the visible page. Publishing blanks harmless text in a patch as `<redacted>`; write it again by hand: in `useNewest.ts` the signal is an `AbortSignal` timeout of `PATIENCE`. No test has been shown red yet: that is this ticket's job.

**Out of scope:** the turn at 10 minutes, dates on old pictures, no answer and «Prøv igjen» (the third ticket); the access code (#16); alerts.

## Design

**Ett blikk**, approved by the owner on #15. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/sketch.html) (download it and open it with `?s=<state>`; the states are listed at the top of the file). Where the sketch and `docs/design/README.md` differ, the match points below win. The barn is drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [new picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-mobile.png) · [new picture, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-desktop.png) · [4 min, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-minutt-mobile.png) · [before the first picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-forste-mobile.png) · [phone on its side, 844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-ny-liggende-etter.png).

**Match points**, numbered as on #15; the first ticket built the page they sit in. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's.

- **M1. The chip** stands on the right in the header.
- **M2. States**, the parts that apply here.

  | State | Chip | Number row | Fact, left | Fact, right in `muted` | Picture |
  | --- | --- | --- | --- | --- | --- |
  | Newest picture under 1 min old | ring with a dot, «Kameraet sender» | «4 sek siden siste bilde» | «Kom 03:12:08» | «Grense 10 min» | clear |
  | 1 min or more | dashed ring, «Venter» | «4 min siden siste bilde» | «Kom 03:08:12» | «Grense 10 min» | clear |
  | No picture ever | dashed ring, «Venter» | «Venter på det første bildet» | «Kameraet har ikke sendt noe ennå.» | none | dashed frame |
  | Asking, no recent answer | none | «Henter siste bilde» | none | none | dashed frame, or the last picture |

- **M3. Numbers.** The number is 48/600, its unit 22/600, the words beside it 19/400. Whole units rounded down, never below 0: «8 sek», «4 min», «2 t», «52 t 8 min»; hours are not turned into days.
- **M6. Nothing below the number moves** when the row goes from a sentence to a number.
- **M8. Asking.** Every 5 s while the page is open, and at once with a redraw when the page becomes visible again. An answer older than 12 s is no longer recent. A new picture, its time and its age change together, once the picture is ready to draw, without animation and without an empty moment.
- **M10. The age comes from the receiver's clock**, never the phone's. The `newest` answer has no "now", so the app's server adds it. Not in the sketch, which has one made-up clock.
- **M12. Phone on its side** (landscape, under 500 px high): the picture box is `calc(100dvh - 160px)` high, so number and facts stay on the screen.
- **M13. At 320 px and at 200 % text** nothing is cut and nothing scrolls sideways; the right-hand fact goes to its own line under the left one.
- **M15. Screen reader.** The chip is `role="status"`, so a change of state is read out and the ticking age is not.

**Differs from `docs/design`, on purpose:** «Venter» with the dashed ring from 1 minute, because «Kameraet sender» would say more than we know; «Grense 10 min» where `Main` says «Varsler etter 10 min», because no alert exists before #20.

**New part, as a class and not inline:** the height cap in landscape. No new tokens.

## Decisions

- **The words for the age** (design): «8 sek siden siste bilde» beside «Kom 03:12:04», because it is the design system's wording, and the criterion gives «for 8 sekunder siden» as an example of an age. Rejected: the literal words, which would differ from every other screen. Two-way door.
- **What the page says from 1 to 10 minutes without a picture** (design): «Venter» with the dashed ring, not amber, because «Kameraet sender» would claim more than we know. Rejected: «Kameraet sender» right up to 10 minutes. Two-way door.
- **The words for the limit** (design): «Grense 10 min», because the page sends no alerts before #20. Rejected: «Varsler etter 10 min», as on the design system's Fjøset screen. Two-way door.
- **The phone on its side** (design): the picture's height is capped so the age stays on the screen, because a picture without its age gives false calm. Rejected: the picture at full width, with the age below the screen. Two-way door.

---

# 3. Fjøsopptakeren: the page says when it can't see the barn

Waits for: ticket 2

## Problem

When pictures stop, or the page gets no answer, the farmer must not go on trusting an old picture. The page has to say that it can't see the barn, and since when.

This is the last of three tickets cut from #15.

## Acceptance criteria

- [ ] When the newest picture is 10 minutes old or more, the page says so: «Ser ikke fjøset», «38 min uten bilder» and «Ingen bilder siden 02:34», in amber as M2 says, with the picture dimmed and tagged «Gammelt bilde, 02:34». Everything turns at the same moment, and a time more than 20 hours old has its date.
- [ ] When the receiver does not answer within 5 seconds, or the picture's download stalls that long, the page says «Får ikke kontakt med Lammevakt» and «Vet ikke», never in amber. This holds with and without an earlier picture, and an earlier one keeps its time and age: «Bilde 03:08:00, 4 min gammelt».
- [ ] When the receiver answers again, the page comes back by itself; «Prøv igjen» asks at once.
- [ ] When the phone is taken up after two hours, the page says «Henter siste bilde» over a dimmed picture until the answer comes, not «Ser ikke fjøset» or «2 t uten svar».
- [ ] **Quality:** Access: in each of these states, at 390 and 320 px width, nothing scrolls sideways and axe finds no serious or critical problem.

## Scope

The states at 10 minutes and without an answer, the button «Prøv igjen», and dates on old times. The verify guide gets both states and how QA makes them. About 200 lines.

- **Sleep:** the time since the last answer is counted with `Date.now()`, which goes on while the phone sleeps. After more than 12 s without questions, the count of «uten svar» starts over.
- **Known from the draft:** in the worst case without an answer, on a phone on its side, the last line ends about 5 px below the edge. M12 gives that; a small scroll is accepted.
- **Accepted debts:** a file the receiver takes as a JPEG but the browser can't draw, a missing or wrong key on the app's server, and a phone without a network all read as «Får ikke kontakt med Lammevakt».

**Reuse:** the run that measured #15 built all of it, and its check passed. Take this ticket's part of [the draft](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/implement-2026-12-22T175913Z/draft.patch), made on `48caf6b`. The spec run cut it into the three tickets; this part is what the draft has beyond the first two, 164 lines counted. The estimate adds tests for the stalled download and the phone that has slept, which the draft only probed. Publishing blanks harmless text in a patch as `<redacted>`; write it again by hand: in `useNewest.ts` the signal is an `AbortSignal` timeout of `PATIENCE`. No test has been shown red yet: that is this ticket's job.

**Out of scope:** alerts (#20); telling a wrong key or a phone without a network apart from a receiver that is down; the access code (#16).

## Design

**Ett blikk**, approved by the owner on #15. [Canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/sketch.html) (download it and open it with `?s=<state>`; the states are listed at the top of the file). Where the sketch and `docs/design/README.md` differ, the match points below win. The barn is drawn, and the label in the picture belongs to the sketch.

**Screens to match:** [over 10 min, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-blind-mobile.png) · [over 10 min, 1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-blind-desktop.png) · [phone taken up again, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-tilbake-mobile.png) · [no answer, no picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-utensvar-tom-mobile.png) · [no answer, picture under 1 min, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-utensvar-mobile.png) · [no answer, older picture, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-utensvar-minutt-mobile.png) · [worst case, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-verst-mobile.png) · [worst case, 320](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-verst-320.png) · [worst case without an answer, 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/15/design-2026-12-22T171015Z/ett-blikk-fjoset-verst-utensvar-mobile.png).

**Match points**, numbered as on #15; the first two tickets built the rest. Copy tokens and `lv-` parts from `docs/design/`; sizes not named here are the design system's.

- **M2. States**, the ones this ticket adds or changes.

  | State | Chip | Number row | Fact, left | Fact, right in `muted` | Picture |
  | --- | --- | --- | --- | --- | --- |
  | 10 min or more | ring with a slash, «Ser ikke fjøset», in `past` | «38 min uten bilder», in `past` | «Ingen bilder siden 02:34» | «Grense 10 min» | dimmed, tagged |
  | Asking, no recent answer | none | «Henter siste bilde» | none | none | dashed frame, or the last picture as M5 says |
  | No answer | dashed ring, «Vet ikke» | «5 sek uten svar» | «Får ikke kontakt med Lammevakt» | «Bilde 03:08:00, 4 min gammelt»; none without a picture | dashed frame, or the last picture as M5 says |

- **M3. Times.** With seconds after «Bilde», without after «Ingen bilder siden» and in the tag. A time more than 20 hours old gets its date, after «Kom» too: «18. april 23:04», with no break inside «18. april».
- **M5. An old picture looks old.** `brightness(.38)` and the tag «Gammelt bilde, 02:34», 16 px from the left and 12 px from the top. This happens at 10 min when the receiver answers, and at 1 min when there is no recent answer.
- **M6. Nothing below the number moves** when the state changes.
- **M7. At 10 minutes everything turns together**: chip, number, words, colour, dimming and tag. Amber shows only when a recent answer says so. No answer is never amber.
- **M9. One 5-second limit** covers the answer and the picture's download. A failure that comes at once also waits: the screen stays as it is until 5 s after the first question without an answer, then the no-answer state shows, counting from that question. The page goes on asking by itself.
- **M11. «Prøv igjen»** shows only in the no-answer state, 20 px under the facts: full width, 56 px high, `control`. A tap asks at once, or joins the question already on its way; the button says «Prøver» on `pressed`, with `aria-disabled`, for as long as that takes and at least 600 ms. When the button goes away with the focus on it, the focus moves to the `h1`.
- **M12. Phone on its side**: number and facts stay on the screen. «Prøv igjen» may need a scroll.
- **M13. At 320 px and at 200 % text** nothing is cut and nothing scrolls sideways; the right-hand fact goes to its own line under the left one.
- **M15. Screen reader.** Alt text for a dimmed picture: «Gammelt bilde fra fjøset, 02:34».

**Differs from `docs/design`, on purpose:** seconds in «5 sek uten svar» and in the age after «Bilde», because «0 min» would be wrong.

**New part, as a class and not inline:** the button's busy look. No new tokens.

## Decisions

- **When amber may show** (design): only when a recent answer from the receiver gives a picture 10 minutes old or more, because a phone that has slept, or a receiver that is down, says nothing about the camera. Rejected: counting on from the last known picture. Two-way door.
- **How a missing answer is counted** (design): from the first question without an answer, in seconds under one minute, because «0 min uten svar» would be wrong. Rejected: whole minutes only, as the design system says for all other durations. Two-way door.
- **The picture's age when there is no answer** (design): it stays on the screen: «Bilde 03:08:00, 4 min gammelt», because the first criterion asks for both clock time and age, and «uten svar» counts something else. Rejected: the clock time only. Two-way door.
- **What the 5 seconds cover** (design): the answer and the picture's download together, because a picture that stalls is also a receiver that does not answer. Rejected: the answer only, which left «Henter siste bilde» standing. Two-way door.
- **When a dropped connection shows** (design): 5 seconds after the first question without an answer; the picture dims once it is 1 minute old, because the page would flicker on weak 4G. Rejected: at the first failure. Two-way door.
