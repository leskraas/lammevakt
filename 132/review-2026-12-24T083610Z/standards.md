# Standards: leskraas/lammevakt#132 (closes #56)

Range `origin/main...ab966b5`, the whole PR, read cold (no PR body, no earlier runs).
**No critical, high or medium finding. 5 low ones.** No documented rule is broken outright. Under `phase: poc` none of them
routes back.

Paths are under `pocs/fodselsuret/` unless said otherwise. "Judgement" marks a smell or design call, not a broken rule.

## Findings

### S1. Low (judgement: Feature Envy, wide interface). Which undo the page shows is worked out in three places outside `Undo.tsx`
`src/Lambings.tsx:406-410`, `:430`, `:434`; `src/LambingPage.tsx:15-27`, `:35`, `:73`
- `Lambings` finds the failed undo (`bars.find(... && failed)`), chooses the handler inline (`failed ? onBar(failed) : onUndo(opened)`),
  and `onUndo` then compares `openUndo()`'s last step with the lambing's.
- `LambingPage` chooses the step again (`failed?.steps ?? steps`) and takes `failed`, `reason` and `onUndo`, where `onUndo` means
  undo, try again or discard.
- **Scenario:** 2g or 2h changes which undo counts for a lambing (say, a refused one beside an open one). The step in the text,
  the word on the button and what the tap sends are then three edits, and a missed one sends another undo than the one named.
  All three agree today.
- **Fix:** one function in `src/Undo.tsx`, next to `openUndo`, that gives a lambing's undo: its failed one, else the bar when it has
  the last step, else a new `{ id, name, steps: [last] }`. Pass that one `undo` to the page, which reads step, label and frame from
  it as `UndoBar` does; `onUndo={() => onBar(undo)}`. The local `onUndo` goes.

### S2. Low (missing tests). New behaviour on the page that no test holds
`e2e/page.spec.ts`
- «Prøv igjen» and «Forkast» in the unsaved step's frame **on the page**. The test at `:34` only reads the frame's text. The list's
  code moves the focus to a row (`document.getElementById(row)`, `setChanged`) that isn't on the page, so the focus rests on
  `LambingPage`'s layout effect alone.
- The other phone ending the lambing while its page is open: `isAstray` (`src/Lambings.tsx:181-184`) through a refresh, or through
  a refused undo.
- **Shown:** I drove these with a throwaway spec and they work now: the step is saved or dropped, the focus is on the `h1`, and an
  ended lambing leads to the list with «A: Vannblære 08:59 er ikke angret. Fødselen er ferdig 09:19.»
- **Scenario:** 2g changes the focus effect for its time form, and the focus falls to the page after «Forkast» (M24) with every
  test green.
- **Fix:** add «Prøv igjen» and «Forkast» on the page to the test with the server stopped, with a check of the focus, and one
  «Ferdig» on the other phone to the refused-undo test.

### S3. Low (docs, `docs/agents/verify/README.md`: the feature file says how QA drives it). When the bar goes is no longer the whole truth
`README.md:25-26`; `docs/agents/verify/features/fodselsuret.md`, Sub-features («It goes at the next tap on a step or a start, or a
reload, never by itself»); cause in `src/Lambings.tsx:406-410` with `settleUndo` in `src/Undo.tsx`
- An undo on one lambing's page now also takes away another lambing's bar, a failed one too.
- **Shown:** without contact, «Angre» on B's page, then on A's page. The list's bar goes from «B: Vannblære 09:09 er ikke angret.»
  to «A: Vannblære 08:59 er ikke angret.», and B's page is back to a plain «Angre «Vannblære» 09:09».
- Nothing is lost: B's step still stands and can be undone from its page. It also matches today's rule that the next step clears the
  bar. Only the two texts are wrong.
- **Fix:** «... at the next tap on a step or a start, or an undo on another lambing's page» in both.

### S4. Low (quality: Failure). The page never says that there is no contact
`src/Lambings.tsx:429-440`
- `noContactSince` is drawn only in the list's dock. The page returns before it.
- **Shown:** `/fodsel/1` open, the server's calls aborted, `visibilitychange`: the page looks the same as with contact. The list
  says «Ingen kontakt siden 03:12» in that state.
- **Scenario:** the farmer unlocks the phone on a lambing's page without contact. The other phone has logged «Lam født», and
  nothing says that the steps and the clock may be old. `docs/design/README.md`, The idea: «Say only what we know. An old picture
  looks old.»
- Neither #56 nor its approved pictures has the line on the page, and a failed undo does say so (M14). So this is a debt or a
  product question, not something the build missed.
- **Fix, if wanted:** the same `.contact` line on the page, drawn from the same state.

### S5. Low (judgement: Duplicated Code). `page.spec.ts` copies helpers again
`e2e/page.spec.ts:7-25`
- `TIME`, `says`, `button`, `names`, `settle`, `calls` and `gone` are the same as in `e2e/undo.spec.ts:7-15`; `settle`, `calls` and
  `gone` also stand in `lamb`, `refused` and `unsaved`. `settle` carries the app's 600 ms (`QUIET`).
- **Scenario:** `QUIET` changes, and five files must follow, or their taps are ignored and the tests time out.
- The copying is the pattern on `main`, and no rule is against it. **Fix:** move the shared ones to `e2e/serve.ts`, as was done with
  `loseAnswer` and `openFarm`. Best as its own change.

## Held against the rules, nothing to report

- **ADR 0001:** `--line`, `.lv-back`, `.lv-list` and the third column of `.lv-steps` are copied, not imported.
- **ADR 0002, AGENTS.md:** no new dependency, no guard file touched, no secret, no barn picture. Code and docs are English, screens
  Norwegian.
- **ADR 0005:** the page's undo goes through the same server function and `runAction`; no new action.
- **ADR 0006:** `/fodsel/1` without the code gives the code screen, `cache-control: no-store`, and no name in the HTML (`curl`).
- **`runningClock` decides the clock** on the page too, through the shared `Clock`.
- **Design system:** no surface in a surface, no amber but the clock's, no light button on the page, 60 px rows. «Angre» on the page
  is 48 px high, as in the approved picture; the design README asks 56 for «buttons used in the barn».
- **Module shape:** `Lambings.tsx` (603 lines) now draws both screens. #56's Scope asks for that («Keep it where it is and let the page
  be drawn from it»), so it is no finding. The `_farm` layout route is a sound seam: the loader stays put while the address changes.
- **Verify doc:** the addresses, the ports (4112 to 4171), the names and the 600 ms are true at the head.

## Qualities

- **Speed:** moving between list and page sends 0 requests, counted in `page.spec.ts` with everything aborted. The installed router
  reruns a loader without `staleTime` only for a route that is entered, not one that stays, so dropping the stale time holds.
- **Failure:** an undo without an answer changes nothing and says so. S4 is the gap. Calls keep their timeout (`inTime()`).
- **Access:** axe runs on the page in `page.spec.ts` (no `serious` or `critical`), and the focus goes to the `h1` and back to the
  same lambing. The rest is the UI reader's.
- **Security:** the page adds no endpoint and no new input to the server; the id in the address is only compared with the list.
- **Insight, Data:** not touched. No migration, and undos are logged as before.

## Checks

In my own worktree at `ab966b5`, in a separate network namespace, since other readers use the same ports:
- `vite build`: pass. `tsc`: pass. `playwright test`: 83 passed.
- An earlier run outside the namespace failed with many tests red while other servers were running on the machine. I take it as port
  collisions, did not look further, and none of them failed in the isolated run.

## Rules this review wanted and could not find

None.

## Skills

- `bredvid-engineering:code-review` (Standards axis with its smell baseline) and `bredvid-engineering:codebase-design`: ran inline.
- The repo has no convention skills of its own. Design lint: not set, so no report.
