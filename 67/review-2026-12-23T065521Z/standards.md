# Standards: PR #67, issue #59

Range `origin/main...HEAD`, head `50eb317`, whole PR (lockfile read for versions only). Reader: Standards, plus
every quality in `qualities.md`. Bar: phase `poc`.

**Verdict: PASS.** No critical or high finding, nothing on the happy path, no secret, no one-way door.
2 medium, 3 low. Both mediums have a small fix; nothing here needs the owner.

`fjosopptakeren`'s own `pnpm check` passed in a private copy: build, `tsc`, 22 receiver tests, 1 page test. The page
test then passed 21 of 21 repeats (15 with 2 workers, 6 with 6 workers).

## Findings

### S1. Medium. The QA guide's cleanup leaves the receiver running

- **Where:** `docs/agents/verify/features/newest-picture.md:18-22`, with `docs/agents/verify/README.md:56`.
- **Rule:** `docs/agents/verify/README.md`, Verifying lammevakt: each file says "how QA launches it, drives it"; issue
  #59, Scope, asks for "a guide [...] for how QA starts and drives the page".
- **Kind:** documentation defect the diff introduces. The existing cleanup is `kill $!`, which was right while the
  receiver was the only background job. The new guide starts the app "in the same shell", so `$!` is now the app.
- **Shown:** I ran the launch, the app, `kill $APP`, then `kill $!` as written:
  `kill: (9484) - No such process`, and afterwards `http://127.0.0.1:18080/` still answered `401`.
- **Scenario:** QA follows the guide. The receiver keeps ports 18080 and 12121, and `rm -r "$QA_DIR"` deletes the data
  under it. The next launch in that container can't bind, so the guide's `until grep -q "receiver ready"` loop should
  never end (read from the code, not run).
- **Fix:** in `docs/agents/verify/README.md`, add `RECEIVER=$!` right after the receiver's launch line (before the
  `until` loop), and make Cleanup `kill $RECEIVER`.

### S2. Medium. A failure while the answer's body is read escapes `askReceiver`

- **Where:** `src/receiver.server.ts:11` (`return answer`), met at `src/api.ts:8` and `src/routes/bilde.$id.ts:10`
  (all in `pocs/fjosopptakeren/`).
- **Rule:** qualities **Failure** and **Insight**; the module's own comment, "Why it failed stays in the server's log";
  the guide's "The app's output says which". From `codebase-design`: the seam is in the wrong place. The module owns
  the timeout, the log and the masking, but hands out a raw `Response`, so the second half of the call happens outside
  all three.
- **Shown**, with a fake receiver behind the built app:
  - The picture stalls after 1,000 bytes: `/bilde/a` answers **200**, sends 1,000 B, and is cut at 5.0 s. The app's
    log is empty.
  - `newest` answers 200 with HTML: the browser gets the parser's text, `Unexpected token '<', "<html>capt"... is not
    valid JSON`, instead of `No answer`. The app's log is empty.
- **Scenario:** a slow line to the receiver takes over 5 s for one picture. The farmer sees half a picture or a broken
  one under a correct «Kom», and nobody can see why. The next two tickets (#15) build polling and "no answer" on this
  function, so it is cheapest to fix now.
- **Fix, tried in my copy** (`tsc` and the page test pass): give it the reader, so the body is read inside the `try`.
  `askReceiver<T>(path, read: (answer: Response) => Promise<T>)` with `return await read(answer)`; callers pass
  `(answer) => answer.json()` and `(answer) => answer.arrayBuffer()`. The same two probes then give 502 and
  `No answer`, each with its cause in the log. The cost is that a picture is held in memory (at most 5 MB, the
  receiver's limit) instead of streamed.
- **Under `poc`:** off the happy path, so it does not route back. If it is not fixed, it is a `Debt:` line.

### S3. Low. Four built behaviours have no test that fails without them

- **Where:** `pocs/fjosopptakeren/e2e/newest.spec.ts`.
- **Shown:** mutations in my copy. The test stays green with each of these: `.number-row`'s `min-height: 50px` removed
  (M6), the dashed frame's 16 px sides removed (M6), `RECEIVER_KEY.trim()` removed, `AbortSignal.timeout(5_000)`
  removed.
- **Red as they should be:** the Oslo time zone, `contain`, the two waiting texts and the fact line swapped, the key
  in a response header, the key in the log.
- **Rule:** the `poc` bar asks for one happy-path test shown red, which this is. So these are `Debt:` lines, not a
  breach. The number row is the one worth a line now, since the next ticket fills it:
  `await expect(page.locator('.number-row')).toHaveCSS('min-height', '50px')`.

### S4. Low, judgement call. Mysterious Name: `Barn` / `BARN`, and `pictureAt`

- **Where:** `pocs/fjosopptakeren/src/routes/index.tsx:8` and `:38`; `src/api.ts:12`.
- `Barn` is the page and `BARN` is an icon in the same file, one shift key apart; `{BARN}` inside `Barn` reads as
  recursion. `pictureAt(id)` reads as "the picture at a time" beside `times.ts`, where `at` is a time; it returns a
  URL. It is also a one-line pass-through with one caller.
- **Fix:** `BARN` to `barnIcon`; `pictureAt` to `pictureUrl`, or inline `/bilde/${picture.id}` in `index.tsx`.

### S5. Low, judgement call. The stylesheet's header says more than is true

- **Where:** `pocs/fjosopptakeren/src/styles.css:1`, "Copied from docs/design/tokens.css and components.css: only what
  this POC uses."
- `.lv-top` (`min-height`, `flex-wrap`, other gap) and `.lv-shot` (no `margin-top: -8px`, no `background: #000`)
  differ from `components.css` with no note; only `.lv-img`'s `contain` has one. The differences themselves follow M1,
  M4 and M13, so the values are right.
- **Scenario:** the next ticket copies `.lv-chip` and the rest, "restores" these to match the source, and gets back
  the cut header at 200 % text or a black frame around the picture.
- **Fix:** say in the header that `.lv-top` and `.lv-shot` are changed for the larger text and the whole picture.

## Qualities, each held against the diff

- **Speed:** clean. One data request on opening, then one picture, which can only follow the answer. The picture is
  `immutable` by id, so it is not fetched twice. No list, so no N+1.
- **Failure:** S2. The call has a timeout. Staying on «Henter siste bilde» without an answer is settled in the spec.
- **Access:** axe and the sideways-scroll check run on all three states at 195, 320 and 390 px in the test.
- **Security:** the key is in no public file and no answer; the test catches both leaks when I plant them. The id is
  encoded before it reaches the receiver's address.
- **Insight:** S2. A refused or wrong answer, no connection and missing settings go through the logging `catch`.
- **Data:** no migration and nothing stored.

## Checked, no finding

- **Versions:** every new dependency is exact, and shared ones match `pocs/fodselsuret`. No unpinned `npx` or `dlx`.
- **Guard files, CI, language:** none touched; screens Norwegian, the rest English; `GLOSSARY.md`'s words used.
- **Pictures:** the test draws its own, labelled «Generert testbilde, ikke et ekte fjøs». None is committed.
- **Code repeated from `pocs/fodselsuret`** (config, Oslo clock, CSS): endorsed by ADR 0001.
- **`e2e/barn.ts`'s "both are ours" guard:** works. With a leftover receiver on 4131 the test failed with that message.
- **Fixed test ports 4130 to 4132:** documented in the guide, and apart from `fodselsuret`'s. Two checkouts testing at
  once on one machine collide: one of my mutation runs went red on an unrelated line, most likely from another reader's
  run. Rerun alone, it failed on the right line. Not a defect of the PR.

## Rules this review wanted and could not find

- How long a barn picture may stay on a phone. `bilde.$id.ts` allows a year in the browser's cache, and pictures are
  personal data. It matters once the access code (#16) can be withdrawn.

## Skills

- Ran, inline: `bredvid-engineering:code-review` (Standards axis with the smell baseline),
  `bredvid-engineering:codebase-design`.
- Skipped: repo convention skills; `.claude/skills/` does not exist.
- The shared checkout is unchanged (`git status` clean). All runs were in `tmp-standards/`.
