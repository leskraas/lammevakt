# UI reader: leskraas/lammevakt#132 (closes #56)

Range: `git diff origin/main...ab966b5`, the whole PR. Read cold, and driven in the production build in Chromium at
390, 1440, 320 and 195 px (195 = a 390 px phone with the text at 200 %). Compared by eye with the sketches for one
lambing, four lambs, an undo not saved and the list; one lambing also at 1440.
No finding is high or critical, and none breaks a match point on the happy path. Fixes below are proposed, not tried.

## Findings

### 1. Medium: an undo under way looks like it is on another lambing
- **Where:** `pocs/fodselsuret/src/Lambings.tsx:433` (page) and `:502` (bar). Both use `busy={saving === 'undo'}`, which
  doesn't say which lambing. Every other busy key does (`water_bag-${id}`). Before this PR only the bar could undo, so one key was enough.
- **Scenario (reproduced):** the server hangs. B has the bar «B: Lam født 09:13». Tap «Angre» on A's page, go back: B's
  «Angre» in the bar is `aria-busy=true`, in the busy tone. Open B: «Angre «Lam født» 09:13» is busy too. It looks as
  if B's lamb is being taken back. A's undo can hang for 12 s a try. Nothing wrong is saved.
- **Evidence:** `ui-wrong-lambing-busy.png`.
- **Fix:** key it by lambing, `alone(`undo-${bar.id}`, ...)`, and compare with `opened.id` and `bar.id`. Test: hold A's undo,
  open B, expect no `aria-busy=true` there.

### 2. Medium: an undo on one lambing's page removes another lambing's bar, also one that says «er ikke angret»
- **Where:** `pocs/fodselsuret/src/Undo.tsx:44-45` (`settleUndo` → `setBar`, which replaces any bar that isn't refused),
  newly reached from `onUndo`, `Lambings.tsx:405`.
- **Scenario (reproduced):** without contact, «Angre» on A: ««Vannblære» 08:22 er ikke angret.» with «Prøv igjen», and the list says
  the same. Contact returns. Open B and undo its last step. A's message is now gone from the list and from A's page, which shows the
  plain «Angre «Vannblære»» again. The step is still there, so A's clock is right, but nothing says that the undo failed.
  An ordinary «Angre» bar for B also goes when A is undone.
- **Rule:** the POC's README says the bar «goes at the next tap on a step or a start»; an undo is neither. M14 puts the message in the button's place.
- **Fix:** let a successful undo change only its own lambing's bar. For two failures at once, either keep one per lambing or
  accept that the newest wins and say so in the README. Test: the scenario above.

### 3. Low: with a date, a step's time is cut at 200 % text, and the row is cramped at 320 px
- **Where:** `pocs/fodselsuret/src/styles.css:83-86`. `.lv-list b { flex: none }` can't shrink or wrap, and `.lv-list` has `overflow: hidden`.
- **Scenario (reproduced):** a step more than 20 hours old, such as «23. desember 06:33». At 195 px the time ends at x=199 in a list that
  ends at 179, so the minutes are cut off. At 320 px «Vannblære» runs 14 px into the padding, 2 px from the card's edge, and
  «Lam født, lam 1» takes three lines. At 390 px everything fits.
- **Evidence:** `ui-date-cut-at-200-percent.png`.
- **Fix:** let `b` shrink and wrap under 250 px (`flex: 0 1 auto`), and move the `flex-wrap: wrap` of `li` up to about 350 px.

### 4. Low: a tap on empty space or a step row moves the focus to the h1 within a second
- **Where:** `pocs/fodselsuret/src/LambingPage.tsx:40-42`. The layout effect has no dependencies, and the clock renders the page every second.
- **Scenario (reproduced):** tap a row in «Steg»: `activeElement` is `body`, and 1.2 s later `h1`. Sighted users see nothing, and selected text
  stays selected. Inferred, not tested: a screen reader may jump to the name and read it again.
- **Rule:** M24 wants the focus never dropped, so the effect is right when a button goes, not on each tick.
- **Fix:** run it when what is shown changes: the steps, the failed undo, or the unsaved frames.

### 5. Low, needs a phone: a long press on «Endre» or «I gang» may open the browser's link menu
- **Where:** `pocs/fodselsuret/src/styles.css:33`. These are the app's first links that look like buttons. `.lv-btn` already turns off text selection
  and the tap flash, but not iOS's link callout.
- **Fix:** `-webkit-touch-callout: none` on `.lv-btn`. Not reproducible in Chromium.

## Follow-up, not a finding

- «Ingen kontakt siden 03:12» is only in the list's bottom bar, so the lambing's page doesn't say it (checked: 0 on the page, 1 on the list).
  #56 doesn't ask for it, and M15 of #12 places it in that bar.

## Match points

| Point | Result |
| --- | --- |
| M4 «Endre» | Holds. Text only, at the right, 67 x 56 px. The other two are equally wide: 129 px at 390, 234 at 1440, 94 at 320 |
| M10 Step not saved | Holds. Same frame and words, under the clock |
| M13 Refused undo | Holds by the code and the PR's e2e test, which I read and did not run |
| M14 Undo not through | Holds. Dashed frame in the button's place, «Prøv igjen», and the same in the list's bar. See finding 2 |
| M16 Page | Holds. h1 24/600, h2 17/600, time 600 in 52 px, 16 px gap, rows 60 and 61 px, undo full width and 20 px down |
| M21 Undoing the start | Holds, also when the farmer has gone back to the list before the answer |
| M24 Focus | Holds: h1 on the page, the lambing back on the list, h1 after an undone start. See finding 4 |
| M25 No request | Holds by the PR's e2e test, which I read and did not run. I moved between them with the data calls blocked |
| M26 Words | Holds. No «hjelp», «ring» or «bør» |

## What held up

- Names of 40 characters, with and without spaces, and «Uten navn» wrap without overflow on the page. Four lambs fit at 390 px.
- A double tap on «I gang» stays in the app, and a double tap on «Endre» does not undo anything.
- «Forward» to a lambing whose start is undone, and a lambing the other phone ended while its page was open, both lead to the list.
- No page errors in the browser.
- At 195 px the list's step buttons and clock overflow slightly. The buttons were two columns there before this PR too, so it is not counted.

## UI checks

The sketch: no unlisted deviation found. Tokens: `--line`, `.lv-back`, `.lv-steps` and `.lv-list` match `docs/design/`. History goes through `useLeave`
for both ways out. No new keyboard listener, search param or global style override. Tests assert what the user sees.

## Skills

- Ran: `emil-design-eng`, `break-ui` (report only), `mobile-native`, and `ui-checks.md`.
- Skipped: `animation-performance` and `apple-design`, since the diff adds no motion, gesture, sheet or spring.
- `design-lint` and `web-guidance` are not set.
- Not tested: a real phone, Safari, or a screen reader.
