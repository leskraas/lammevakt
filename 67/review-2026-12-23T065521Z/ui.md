# UI reader: PR #67, issue #59

Head `50eb317`, range `origin/main...HEAD`. I did not read the PR body, comments or earlier runs. I built a copy
of the app in `run/tmp-ui/app` and drove it with Playwright against a stand-in receiver, so each answer could be slowed,
broken or left out. Nothing in the checkout was changed.

**Result: 1 medium, 2 low. Nothing high or critical. Under the `poc` bar none of them sends the PR back.**

Screenshots: `ui-states.png` (12 states on one sheet), `ui-picture-fails-390.png`.

## Findings

### U1. medium: the time shows over an empty or broken picture until the bytes are there

- **Where:** `pocs/fjosopptakeren/src/routes/index.tsx:11` and `:20-21`.
- **What:** the page swaps the dashed frame for the `<img>` when the *answer* arrives, not when the *picture* can be
  drawn. The picture is a second request, which can be slow or fail by itself.
- **Seen at 390 px:**

  | The picture's request | What the page shows |
  | --- | --- |
  | Takes 4 s | The frame disappears; an empty dark box over «Kom 03:12:08» for the 4 s |
  | 404 from the receiver (502 from the app) | The browser's broken-picture icon and the alt text, over «Kom 03:12:08» |
  | Never answers | The empty box for 5 s, then the broken icon |
  | Bytes the browser can't draw | The broken icon at once |

- **Rule:** the spec's "When the receiver does not answer, the page goes on saying «Henter siste bilde»" does not hold
  when it is the picture that gets no answer. `docs/agents/verify/features/newest-picture.md` ("as long as the receiver
  does not answer") says the same and is wrong in the same case. `docs/design/README.md`, The idea 2: "Say only what we
  know"; the page gives the time of a picture nobody can see.
- **What limits it:** criterion 2 bans blank and broken only before the first picture and while the answer is on its
  way, so no criterion fails as written. #60 (M8, "once the picture is ready to draw") and #61 (a stalled download) own
  the full behaviour, and the app does not go online before them. That is why it is medium and not high.
- **Proposed fix**, tried in my copy: wait for the picture before showing it.

  ```tsx
  newest().then(ready).then(setPicture).catch(() => {})

  /** The picture once it can be drawn, so its time never stands under an empty or a broken one. */
  async function ready(picture: Picture | null) {
    if (picture) await Object.assign(new Image(), { src: pictureAt(picture.id) }).decode()
    return picture
  }
  ```

  With it, slow, 404 and undrawable all stay on the frame with «Henter siste bilde»; a good picture still shows, with
  one request. `tsc` passes and the PR's own test passes 5 of 5. I did not rerun the never-answers case with the fix.
  No test covers this today: add one that holds or fails `/bilde/**` and expects «Henter siste bilde» and no `img`.
- **Skills:** break-ui, emil-design-eng.

### U2. low: a wrong address answers in English

- **Where:** `pocs/fjosopptakeren/src/router.tsx:4` (no `defaultNotFoundComponent`).
- **What:** `/finnes-ikke` answers 404 with the framework's own «Not Found» and nothing else.
- **Rule:** `AGENTS.md:4`, "Screens are Norwegian".
- **Proposed fix:** a one-line Norwegian not-found component, or a `Debt:` line. The app has one page and no links, so
  a farmer gets here only by mistyping.

### U3. low: the browser test uses fixed ports, and its guard against a stranger's app can miss

- **Where:** `pocs/fjosopptakeren/e2e/barn.ts:23` and `:35-38`.
- **What:** the ports are always 4130 to 4132. When another run on the same machine holds them, the test talks to that
  run's app. The `exitCode` check on line 38 is there to catch this, but it can run before our own server has exited.
- **Seen:** other readers ran this suite at the same time as me. Three of my runs on shared ports then failed on
  missing text (twice on 4130, once on 4730) instead of on the guard. On ports of my own (6810 to 6812) it passed 5 of 5.
- **Proposed fix:** ask the system for free ports (listen on 0, read the port, close). Otherwise a `Debt:` line.
- Outside the UI axis, reported because I hit it. Merge it with Standards if that reader has it too.

**For the fixer:** a red `newest.spec.ts` in any reader's report from this round may be this collision and not the
code. Rerun it alone before acting on it.

## Match points

Measured in the running app at 390, unless another width is given.

| Point | Holds | Measured |
| --- | --- | --- |
| M1 order and frame | yes | Column 600 px, centred at 1440 (x 420). Header 52 px, picture full width, 16 px, row, 6 px, facts. No tabs or placeholders |
| M2 states | yes | All three states have the right sentence, fact and frame. U1 is the moment between two of them |
| M3 times and sentences | yes | `h2` 19/600. «Kom 03:12:08» with the phone set to Auckland; 02:30:05 in the hour the clocks go back; 00:00:00 at midnight |
| M4 whole picture | yes | 16:9 box, `contain`. 4:3, 16:9 and 9:16 pictures all show their full border. No fade, no corners. Zoom is not disabled |
| M6 nothing moves | yes | Row 50 px, facts at y 343.4 in every state. Layout shift 0. Frame 358 px wide with 16 px sides, 1 px dashed `edge`, 18 px corners, icon 56 px in `muted` |
| M13 320 px and 200 % | yes | No sideways scroll at 320 or at 195 (390 at 200 % zoom). With the font sizes doubled at 320 and 390, nothing is cut |
| M14 never blank | yes | The first HTML has the header, frame and «Henter siste bilde», also with JavaScript off |
| M15 alt text | yes | «Siste bilde fra fjøset, 03:12» |

axe found nothing at any severity in the three states at 390 px. No unlisted deviation from the sketch.

## UI checks (`ui-checks.md`)

- **The sketch:** holds, see above.
- **Tokens over classes:** holds. The tokens and `lv-` parts are copied, as ADR 0001 asks, and the two new parts are
  classes. The one repeated colour is `theme-color`, which can't read a CSS variable.
- **Local styles:** holds. No `!important`; the global `:focus-visible` is the design system's own.
- **Tests pin behaviour:** holds. The test reads what the farmer sees and compares the picture's bytes.
- **Keyboard listener, command list, precedence, narrow writes, URL params, history:** not touched. The page has no
  shortcuts, commands, writes, params or navigation.

## Looked at and not raised

- On its side (844 × 390) «Kom» is below the screen, at y 461: #60 owns it (M12).
- «Kom 03:12:08» has no date when the picture is days old: #61 owns it (M3).
- A change of state is not read out by a screen reader: #60 owns it (M15, the chip).
- The empty number row with a picture, and «Henter siste bilde» for good without an answer: settled in the spec.

## Not shown

- Whether Android's own text size setting reaches the page: the fonts are in px with `text-size-adjust: 100%`, as in
  the sketch. My emulation changed nothing either way, so it proves nothing. Try it on a phone.
- The notch, pull-to-refresh and the look in a dark barn need a real phone.

## Skills

- `emil-design-eng`, `break-ui` (report only) and `mobile-native`: loaded and run inline, no subagents.
- `animation-performance`: skipped, the diff has no motion. `apple-design`: skipped, no gestures, sheets or springs.
- Design lint and `web-guidance`: not set.
