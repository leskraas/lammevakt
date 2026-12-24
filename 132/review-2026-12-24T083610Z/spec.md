# Spec review: leskraas/lammevakt#132 against #56

Whole PR, `git diff origin/main...ab966b5`, read cold. Skill: `bredvid-engineering:code-review`, Spec axis only, inline.
Built and driven in Chromium at ab966b5 with a throwaway spec (ports 4378 to 4399, worktree removed).
`vite build && tsc` pass; `e2e/page.spec.ts` and `e2e/undo.spec.ts` 19/19 pass. I did not run the rest of the suite.

**Verdict: CHANGES REQUESTED**, for S1. The other criteria and match points hold.

## Findings

### S1. After an undo on the page, back leaves the lambing off screen (medium; breaks criterion 1 and M16)

- Spec: criterion 1 «"I gang" and the phone's own back lead to the list, at the same lambing»; M16 «the list returns to the same lambing».
- Where: `pocs/fodselsuret/src/Lambings.tsx:186-196` (the layout effect with `leftAt`), `pocs/fodselsuret/src/router.tsx:5`.
- Scenario, 390 x 844, `SEED='A:110,B:100,C:90,D:80,E:70,F:20:5'`: scroll to F (third), «Endre, F», «Angre «Vannblære»», back.
  F now has a 2-hour clock and is last. Undoing a water bag normally moves a lambing down like this.
  Measured top of F: 157 px before, **927 px after** (below the 844 px screen), `scrollY` 408 of a possible 932.
  The same with «I gang» and with `page.goBack()`. The focus is on F, but the farmer sees other ewes.
  Without an undo it returns to 157 px, correctly. Screenshot: `spec-img/back-1-true.png`.
- Cause: the effect's own `scrollBy` never decides the position. TanStack Router's `onRendered` handler runs after it and calls
  `scrollTo(0, 0)` (`router-core/src/scroll-restoration.ts`), then the browser restores the old pixel offset. That is right only when
  no row moved, which is the only case `page.spec.ts` tests. Shown by setting `history.scrollRestoration = 'manual'` on the list
  entry: the list then ends at `scrollY` 0 even without an undo.
- Proposed fix, tried here: `createRouter({ routeTree, scrollRestoration: () => false, ... })` in `src/router.tsx`. The router then sets
  the browser's restoration to manual and doesn't scroll, so the existing effect decides.
  Result: with an undo F is at 403 px, on screen (`scrollY` 932, the end of the list); without one still 157 px, for both ways back.
  `tsc`, `page.spec.ts` and `answers.spec.ts` pass with it (10/10). A reload of the list also kept its scroll (500), where the head goes to 0.
  Not tried in Safari.
- Missing test: in `page.spec.ts`, undo a water bag on the page of a lambing above others, go back both ways, and expect the row
  in the viewport (`toBeInViewport`).

### S2. With a date, a step's time is cut at 200 % text and the name reaches the edge at 320 px (low)

- Spec: criterion 1 «every step with its time»; #11 M16 gives a start older than 20 hours its date.
- Where: `pocs/fodselsuret/src/styles.css`, `.lv-list b { flex: none }` inside `.lv-list { overflow: hidden }`.
- Scenario: a lambing started 25 h ago. At 195 px wide (390 with 200 % text) the row reads «23. desember 08:» and the minutes are
  clipped. At 320 px «Vannblære» runs through the row's 16 px padding to the surface's edge. 390 px is fine.
  Screenshots: `spec-img/page4-195.png`, `spec-img/page4-320.png`.
- Proposed fix: let the time wrap (`flex: 0 1 auto` with `min-width: 52px`), or let the row wrap below about 350 px.

## Follow-ups (seen, but the spec allows or doesn't cover them; no fix asked for)

- An undo on A's page replaces the one open bar, also when it is B's. After «Ferdig» on B, an undo on A's page removes B's «Angre», and
  a finished lambing has no page until 2h. B's «er ikke angret» goes the same way. Decision «How long "Angre" shows»: until the next tap.
  README and the verify doc say only «the next tap on a step or a start»; they could add an undo on a lambing's page.
- «Ingen kontakt siden» (#12 M15) is only on the list. #56 doesn't carry M15 over, and a failed undo or step on the page says so itself.
- A double click on «Endre» with a mouse can leave the focus on `body`: still so 0.75 s later. By the code, the page's next render
  (each second) moves it to the h1. M24 says never dropped to the page.

## Criteria

| Criterion | Holds | Shown by |
| --- | --- | --- |
| 1 page, steps, both ways back | **Partly**: S1 | Page, steps, «lam 1» to «lam 4», clock and focus hold. Position fails when the undo moved the row |
| 2 undo always there, also after a reload; start leads to the list | Yes | `page.spec.ts:117`; also from a deep link, and after reload plus forward |
| 3 no request between pages, unsaved taps kept | Yes | `page.spec.ts:34`: every request aborted, 0 asked for |
| 4 failed undo changes nothing; unsaved step shown | Yes | `page.spec.ts:140`; also both frames at once, «Prøv igjen» on the page, and lost answers |

## Match points

- **M4** holds: text only, right of the row, the other two equally wide (390, 1440).
- **M10, M13, M14** hold. If the other phone ended the lambing, the app goes to the list and the reason stands in the bar there.
- **M16** holds but for S1. Measured at 390: h1 24/600, h2 17/600, 52 px time column, 16 px gap, rows at least 60 px, undo 358 px wide and
  20 px below the list. The pages at 390 and 1440 match the sketch without the time form.
- **M21, M25, M26** hold. **M24** holds but for the double click above.
- Scope: nothing unasked for. No new action, no time setting, no finished lambings. State stays in `Lambings.tsx`, as asked.
  Unknown addresses (`/fodsel/99`, `/fodsel/x`, `/fodsel`) lead to the list. The address follows the decision `/fodsel/<id>`.

Pictures: `/tmp/claude-0/s/769060995533/scratchpad/run.h4h7/evidence/132-review/spec-img/`
