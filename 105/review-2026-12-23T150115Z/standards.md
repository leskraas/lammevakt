# Standards review: leskraas/lammevakt#105 (issue #90)

Head 02619f0, `git diff origin/main...HEAD`. Skills loaded: `bredvid-engineering:code-review` (Standards axis, smell baseline), `bredvid-engineering:codebase-design`. The repo has no convention skills of its own. All paths below are under the repo root. The full check suite was not run here.

**7 findings: 0 critical, 0 high, 2 medium, 5 low.** No guard file, dependency, secret or workflow is touched.

## Medium

### S1. The new 34 kB budget has no test, and the real worst case is already over it
- **Where:** `docs/agents/verify/README.md:60`; `pocs/fjosopptakeren/e2e/natta.spec.ts:168` (the only size assertion, for a day without gaps)
- **Rule:** hard. `docs/agents/verify/README.md`, "Budgets": "`pnpm --dir pocs/fjosopptakeren test` measures them all." `qualities.md`, "Budgets": each has "its command and limit"; "Counts and bytes gate".
- **Shown:** the only size check is `toBeLessThan(20_000)` on a day with no gaps. The 28-gap test measures no bytes. I filled a scratch copy of the app with one picture before the day and one every 600.1 s after it. Natta showed 144 pictures and 144 gaps, and the answer was **34,237 bytes**. The existing test counts a kB as 1,000 bytes, so "up to 34 kB when every picture has a gap around it" fails by 237 bytes. The issue's decision measured 143 pictures; 144 fit in a day.
- **Scenario:** a later field on `gaps` doubles the many-gap answer. The suite stays green, though the README says it measures this budget.
- **Fix:** add that day to `natta.spec.ts` and assert one question and the size. The limit must then be 35 kB, or the row must say it holds for 143 pictures. The 34 kB figure is in the issue's `## Decisions` ("reversible in one line"), so name the correction in the verdict.

### S2. `Store.day` reads the camera's whole history a second time, and the time grows every day
- **Where:** `pocs/fjosopptakeren/receiver/receiver/store.py:106-109` (`of_day`), beside the `pictures` query at 95-100
- **Rule:** `qualities.md`, Speed ("fetch only what it needs, once") and Failure (the app's call stops at 5 s, `src/receiver.server.ts:12`). The issue's scope also says "one read of the day finds the gaps".
- **Shown:** the only index is `(camera, number)`, so `received_at >= ?` cannot use it. `EXPLAIN QUERY PLAN` gives `SEARCH pictures USING INDEX by_camera (camera=?)` plus a temp B-tree: every picture the camera ever sent is visited. Nothing deletes old rows. Best of three, warm cache, on this machine, one picture every 5 s:

  | History | `day()` | `pictures` query (was there) | `of_day` query (new) | One walk back from the newest row, stopping at the day's start |
  | --- | --- | --- | --- | --- |
  | 1 day | 40 ms | 8 ms | 17 ms | 22 ms |
  | 30 days | 202 ms | 94 ms | 78 ms | 26 ms |
  | 90 days | 373 ms | 178 ms | 184 ms | 15 ms |

- **Scenario:** the deploy guide's first machine is Oracle's `VM.Standard.E2.1.Micro`, a fraction of one core. Late in a season Natta gets slower each day and moves towards the 5 s limit; past it the page stays on «Henter natta». Not measured on that machine. The first full scan was there before this PR; the PR adds the second.
- **Fix:** one `SELECT number, id, received_at ... WHERE camera = ? ORDER BY number DESC`, read until the first row older than `start`. That row is `before`. Work out the first of each ten minutes and the gaps from the same rows in Python, sorted by time. No new column or index. It also fixes S3. Tests 23 and 25 already hold the behaviour.

## Low

### S3. Pictures and gaps come from separate reads, so they can disagree
- **Where:** `pocs/fjosopptakeren/receiver/receiver/store.py:94-109`
- **Rule:** the seam should give one consistent answer (`codebase-design`). The function's own docstring promises "the 24 hours up to then", meaning up to its `now`.
- **Shown:** each `SELECT` sees the database as it is at that moment. With a picture saved right after the first query, `day()` returned `pictures` holding only the old one, and a gap whose `to` was the new picture's time (13:04:49.284, the same millisecond as `now`).
- **Scenario:** the camera comes back while Natta is being opened. The page shows a finished grey gap on top with no picture above it, against "a row between the pictures it lies between". Rare, and a reload fixes it.
- **Fix:** the single read in S2.

### S4. `Store.day` returns four unnamed values
- **Where:** `pocs/fjosopptakeren/receiver/receiver/store.py:88-114`, unpacked at `pocs/fjosopptakeren/receiver/receiver/web.py:48-50`
- **Rule:** judgement call, possible Data Clump (smell baseline). `codebase-design`: the interface is everything a caller must know.
- **Shown:** the tuple grew from three to four. The caller must know the order, that rows are `(id, time)`, that gaps are `(from, to)`, and that `None` means "going on". The docstring explains this in one long sentence, and `web.py` then gives each value the name it lacked.
- **Scenario:** a fifth value, or two swapped, breaks at runtime only.
- **Fix:** return a small `NamedTuple` (`now, pictures, before, gaps`), so `web.py` reads fields by name.

### S5. `.lv-gap b` is written in the POC only
- **Where:** `pocs/fjosopptakeren/src/styles.css:45`; missing beside `.lv-gap` in `docs/design/components.css:386`
- **Rule:** the header of `styles.css` lists what the copy changes on purpose, and this is not in it. M21 of the issue: "Add to the design system, don't write in place".
- **Scenario:** the next POC copies `lv-gap` from the design system, and its «37 min» gets the browser's 700 instead of 600.
- **Fix:** add `.lv-gap b { font-weight: 600; }` to `components.css`.

### S6. «date time» is put together in three places
- **Where:** `pocs/fjosopptakeren/src/routes/natta.tsx:95` (new) and `:106`; `pocs/fjosopptakeren/src/times.ts:28`
- **Rule:** judgement call, Duplicated Code (smell baseline).
- **Shown:** `` `${dateOf(x)} ${timeOf(x)}` `` stands twice in `natta.tsx`, 11 lines apart, and `when` in `times.ts` builds the same text.
- **Scenario:** a change to the date form, such as a no-break space before the time, reaches some of them.
- **Fix:** export one `dateAndTimeOf(at)` from `times.ts` and use it in both places in `natta.tsx`.

### S7. The code that stops the receiver's clock is now copied three times
- **Where:** `pocs/fjosopptakeren/receiver/tests/test_receiver.py:481-484` (new), `:460-463`; `pocs/fjosopptakeren/e2e/barn.ts:38`
- **Rule:** judgement call, Duplicated Code and Shotgun Surgery (smell baseline).
- **Shown:** this PR had to change `()` to `(datetime.datetime,)` in both older copies because `store.py` began to call `fromisoformat`, and it added a third.
- **Scenario:** the next use of `datetime` in `store.py` breaks all three in the same way.
- **Fix:** one constant in `test_receiver.py` for tests 23 and 25. The copy in `barn.ts` is in another language and can stay. `test_25` also stands before `test_24`; move it after.

## Follow-ups, not counted

- An app with this change against a receiver without it has no `gaps` in the answer, so `gaps.map` throws and Natta stays on «Henter natta». The two are updated separately (`receiver/deploy/README.md`). It matters first when the page goes online, which the POC's README forbids for now. Read from the code, not run.

## Checked and fine

- **Modules:** `DayLine` hides the clamping, the order and the hour places behind four props, and deleting it would push all of that into the route. `toTime` and `toGap` reject a bad answer at the seam. ADR 0001 is kept: nothing is imported from `docs/design/`.
- **Design rules:** amber only on a gap going on now; `run`, `edge`, `past` and `muted` used as defined; no new motion; Norwegian on screen and English elsewhere; durations rounded down. The new classes are in `components.css` and `docs/design/README.md`.
- **Many gaps against "At most 90 words on a screen":** 28 rows pass 90 words, but the issue requires a row for each gap, so the spec settles it.
- **Access:** one `role="img"` with the count, the hours `aria-hidden`, and `expectGoodPage` run on the 28-gap, 52-hour and going-on states.
- **Security:** queries use parameters, and the key check runs before the new data is read. **Insight:** a bad answer is logged by `askReceiver`. **Data:** no migration.
- **Docs:** the `/day` contract, the verify guides and the design README match the code, except S1.
