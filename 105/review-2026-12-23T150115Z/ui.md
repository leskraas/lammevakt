# UI review: leskraas/lammevakt#105 at 02619f0

3 findings, all low. No critical, high or medium.

How: the built app and the real receiver ran from a copy in the scratchpad, with a stopped clock and the phone's
time zone set to New York. 12 states (2 gaps, going on, 52 h, new camera, 28 gaps, 142 gaps, 11 min going on, a long
gap that ended in the day, calm, half a year, now 12:02, the October clock change) at 195, 320, 390 and 1440 px,
beside the approved screenshots on `agent-evidence`. Chromium only, no real phone.

## Findings

### 1. LOW: the amber frame on the 24-hour line is a closed block, and runs past the line's end, when a gap has just begun
- Where: `pocs/fjosopptakeren/src/dayLine.tsx:25` with `.lv-blind` in `pocs/fjosopptakeren/src/styles.css:50`; the same rule in `docs/design/components.css` (`.lv-blind`).
- Rule: M4, «A gap going on now: an open frame, 2 px in `past`», and AC 3, «each gap is at its true place». `docs/design/README.md`, "24-hour line": «Open amber frame: a gap going on now».
- Scenario (measured): last picture 06:30, now 06:41. At 390 px the piece should be 2.8 px wide, but its two 2 px borders make it 4 px: a solid amber block with no opening, ending 1.2 px outside the line. It is closed until about 16 min at 390 px, 20 min at 320 and 35 min at 195, the first minutes after the limit. The sketch has the same flaw at 12 min, but the issue says the match points win. The row and the count are right, so nothing is hidden.
- Proof: `ui/amber-frame-zoom.png` (11 min at 390, 11 min at 320, 38 min at 390, 24 min at 195).
- Fix: tie the piece to the right end (`right: 0` instead of `left` when `to` is null), and give `.lv-blind` `min-width: 6px; background: var(--bg)` in both CSS files. Rounding up is not in our favour, so it keeps the Watch line's rule. Tried without the background: `ui/line-short-gaps.png`, below the rule. Add an 11-minute gap to the line test.

### 2. LOW: a gap shorter than about 50 minutes is a solid line, not a dashed one
- Where: `.lv-hole` in `pocs/fjosopptakeren/src/styles.css:49` and `docs/design/components.css`.
- Rule: M4, «A gap: a 2 px dashed line in `edge`». `docs/design/README.md`, "The idea" 2: «What we don't know is dashed or dotted.»
- Scenario (shown in Chromium at 390 px): `border-top: dashed` has no room for two dashes and a space, so gaps of 11, 16, 20, 30 and 45 min are solid; 60 min is dashed. With 28 gaps of 47 min the line reads as one solid line with ticks. Other browsers choose their own dash lengths. The sketch does the same, so the look was approved, but the match point says dashed. It is still thinner and darker than the filled part.
- Proof: `ui/line-short-gaps.png`, `ui/sketch-vs-app-new-28.png`.
- Fix: draw the dashes: `height: 2px; background: repeating-linear-gradient(90deg, var(--edge) 0 2px, transparent 2px 4px)` instead of the border, in both files. From about 20 min it shows as dashes; under that there is room for one dot and a space. Longer gaps get finer dashes than the sketch's, so look at the new-camera state after the change. Leaving it, since the sketch was approved, is also defensible.

### 3. LOW: the weight of a gap's length is only in the POC
- Where: `pocs/fjosopptakeren/src/styles.css:45`, `.lv-gap b { font-weight: 600; }`.
- Rule: M21, «Add to the design system, don't write in place», and the file's own header, which lists what differs from `components.css`.
- Scenario: `docs/design/components.css` has no such rule (`screens.html` sets the 600 inline). The next POC that copies `lv-gap` with a `<b>` gets the browser's 700, and the header doesn't name the difference.
- Fix: add `.lv-gap b { font-weight: 600; }` after `.lv-gap` in `docs/design/components.css`.

## Match points
- M2, M3, M5, M8, M9, M20: hold. Caption 15 px with `muted` left and `text` right, line 14 px under it, «Ingen hull over 10 min», «1 hull» only on hours with gaps, rows at least 56 px high with a 12 px corner, true length and date before the day, only the ongoing gap in amber, Norwegian time on a New York phone, no new motion or target.
- M4: holds but for 1 and 2. The hours stand at their places, also when now is 12:02 and over the clock change.
- M21: the line, `lv-gapnow` and the README text are there, but for 3. The `components.css` changes to `lv-cap` and `lv-gap` moved or resized none of the 43 elements measured in `screens.html`.

## What held up (break-ui)
- No sideways scrolling at 195, 320, 390 or 1440 px in any state, including 28 and 142 gaps and «4580 t 31 min uten bilder, 28. september 10:10–nå». The PR's own axe checks at 195, 320 and 390 px passed when run.
- A dated gap that ended in the day («11 t 45 min», «5. april 22:10–09:55») wraps to two lines at 390 px, 57 px high, and stays readable.
- One picture alone between two gaps keeps its 1 px stroke. The line has one label with the count, and the hours under it are hidden from a screen reader.

## UI checks
- The sketch: findings 1 and 2. Tokens over classes: finding 3; colours are tokens. Local styles: hold. Tests pin behaviour: hold; they measure the line's places and the rows' texts.
- Do not apply, since the diff adds no such thing: keyboard listener, command list, precedence, narrow writes, URL params, history.

## Skills
- Ran inline: `emil-design-eng`, `break-ui` (report only), `mobile-native` (nothing new in the diff to report; not checked on a phone).
- Skipped: `animation-performance` and `apple-design`, since the diff has no motion, gesture, sheet or spring.
- No design lint: `design-lint` is not set.
