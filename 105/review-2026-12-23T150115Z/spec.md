# Spec review: leskraas/lammevakt#105 against #90

Head `02619f0748cba42d5ad8a42e73a92978b9d985b0`. Findings: **1** (0 critical, 0 high, 0 medium, 1 low).
Skills: `bredvid-engineering:code-review`, Spec axis. Run inline by this reader.

## Findings

### 1. LOW: the first date stands 8 px lower under the 24-hour line than on the approved screens

- **Where:** `pocs/fjosopptakeren/src/styles.css:72` (`.day, .end { margin-top: 28px; }`), with the new `.lv-ends` right above the first `.day` (`src/routes/natta.tsx:47-49`).
- **Spec:** "Screens to match: 2 gaps, 390 · 2 gaps, 1440 · …"; M2: "then the line; then the days". No match point gives this distance, so nothing overrides the screens.
- **Shown:** at 390 px «7. april» is centred at y=182 on the approved screen and at y=190 in the app. At 1440 px the same 8 px, side by side. The heading, caption, line and hour labels above it are at the same y in both. The sketch has `.night h2.lv-h2:first-child { margin-top: 20px; }` for the first date and 28 px for later ones; the app has 28 px for all.
- **Scenario:** any day with pictures, at any width: everything from the first date down is 8 px lower than drawn. No criterion fails.
- **Fix:** `.lv-ends + .day { margin-top: 20px; }` after the `.day, .end` rule in `src/styles.css`.

## Requirements, each held against the code and the running app

| Requirement | Result |
| --- | --- |
| AC1/M8: a row for each stretch over 10 min, between its pictures, last picture before and first after; 10 min or less is no row | Met. `store.py:101-114` compares every picture, strict `>`. Test 25 has exactly 10 min (no gap) and 10 min + 1 ms (gap). Row between 00:18 and 23:40 in the e2e. `gap.to` is always the first picture of its ten minutes, so the picture above the row is always shown |
| AC2/M9: a gap going on now on top, amber, «06:03–nå» | Met. Frame and text `rgb(255,180,61)`, times `muted` |
| AC2/M8: a gap from before the day has its true length and date | Met: «11 t 45 min», «5. april 22:10–09:55» |
| AC2: nothing for 52 hours is that one row | Met: «52 t 8 min uten bilder», «5. april 02:33–nå», line all amber frame |
| AC3/M2/M3: caption and count, «Ingen hull over 10 min», ongoing gap counts | Met. 15 px, `muted` left and `text` right |
| AC3/M4: 24-hour line | Met. 10 px high, 14 px under the caption; fill `run`; 2 px dashed `edge`; 2 px `past` frame; dashed before the first picture ever; hours 13 px `muted` at true places, also at 00:02. Not tappable |
| AC3/M5: «1 hull» on the hour, nothing without | Met |
| AC4: one label with the count; no sideways scroll at 195, 320, 390; axe | Met with 28 gaps, and also with 144 gaps |
| M8 shape: 1 px dashed `edge`, 12 px corners, 56 px, 16 px text, not a button | Met (measured) |
| M20: Norwegian time, no new motion | Met (phone set to Pacific/Auckland) |
| M21: line and amber frame added to `docs/design/` | Met: `lv-dayline`, `lv-gapnow` and the README text |
| Scope: the receiver gives `from` and `to`, counts the last picture before the day; no new column or index | Met |
| Out of scope: tappable line, alert, reason for silence | None built |
| Size: about 300 lines, under 400 | 299 added, 60 removed |

Scope creep: none. `lv-gap` and `lv-cap` now wrap, and `lv-seen` has a 1 px minimum, in the design system; the 195 px criterion and gaps side by side on the line need them.

## Notes, not findings

- Decision "up to 34 kB when every picture has a gap around it": I measured 34,093 bytes with 143 pictures in the day and 144 gaps, which is 34 kB rounded. The day of 17,280 pictures without gaps is held under 20,000 bytes by a test; nothing tests the 34 kB.
- A gap going on for 10 to about 16 minutes is under 4 px wide on the line at 390 px, so its 2 px frame closes to a solid amber mark. The approved «28 gaps» screen shows the same.

## Checks

Run in a private copy, `/tmp/claude-0/s/764674338050/scratchpad/spec105/app`; the shared worktree is untouched.

- Receiver unit tests: 25 passed.
- `vite build` and `tsc`: pass.
- `playwright test natta`: 8 passed. The other e2e files were not run.
- Own probe of six states (2 gaps, a gap going on, 52 h, new camera, 144 gaps, just past midnight): no sideways scroll and no serious or critical axe finding at 195, 320 and 390 px. Screenshots in `/tmp/claude-0/s/764674338050/scratchpad/spec105/shots`.
