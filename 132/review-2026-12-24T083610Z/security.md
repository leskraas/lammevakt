# Security reader: leskraas/lammevakt#132 (spec: #56)

Range: `git diff origin/main...origin/agent/56-one-lambings-page` (base `cb761c5`, head `ab966b5`), all 11 files.
Method: `security.md`: the built-in review's copy (both phases run by this reader, no sub-tasks), then the items it leaves
out. The built head was also run from a scratch copy, with a made-up code and `DATABASE_URL=memory`.

## Findings

None. No candidate scored 8 or more, and no item of part 2 is broken.

## Candidates looked at and dropped

1. **Authentication bypass: `/fodsel/<id>` opens without the farm's code** (`src/routes/_farm.fodsel.$id.tsx:4`), score 1.
   The loader that calls `list` sits on the parent `src/routes/_farm.tsx`, and `list` gives null without a valid cookie
   (`src/api.ts`, unchanged). Without a cookie, `/fodsel/1`, `/fodsel/99` and `/fodsel/x` answer with the code screen and
   no ewe's name in the source. A wrong cookie on `/fodsel/1` gives no name either.
2. **Data exposure: the new address is cached** (`src/routes/_farm.tsx`, `headers`), score 1. The child routes set no
   headers, but the parent's `cache-control: no-store` is on every `/fodsel/...` answer, with and without the cookie.
3. **XSS through the id in the address or the ewe's name** (`src/Lambings.tsx`, `opened`; `src/LambingPage.tsx`), score 1.
   The id is only compared as text, and names are drawn by React; `src/` has no unsafe HTML. `<script>` in the address and
   in a seeded name, and `"><svg onload=...>` in the address, never came back raw.
4. **Open redirect** (`useLeave`, `src/LambingPage.tsx`; `src/routes/$.tsx`), score 1. The target is the constant `/` or the
   phone's own history. `//evil.example/fodsel/1` and `/fodsel//evil.example` redirect to the same host only.
5. **Someone else's lambing by a guessable id** (IDOR), score 1. One farm, one code (ADR 0006): every signed-in phone already
   sees every ongoing lambing in the list, and the page draws from that same list.

## What part 2 adds

- **Guards:** no guard file is touched. `e2e/open.spec.ts`, the test that strangers get nothing, is unchanged and passes. The
  edit in `e2e/answers.spec.ts` adds «Endre» to the focus check and removes nothing.
- **Supply chain:** `package.json` and `pnpm-lock.yaml` are unchanged.
- **Workflows:** none touched.
- **Agent instructions:** `docs/agents/verify/features/fodselsuret.md` only describes the page, the waits and the ports.
  It has no new command, secret or outside text.
- **CSRF and CORS:** no new server function; the page's undo uses the existing `undo` POST, and opening `/fodsel/<id>`
  changes nothing. The five functions that change a lambing answer 401 without the cookie, and all seven functions answer
  403 to a cross-site POST that carries it.

Built-in categories the diff touches, all checked: input validation (address parameter), authentication and authorization,
XSS, data exposure. Not touched: SQL and command injection, crypto and secrets, deserialization.

## Note, not a finding

`e2e/open.spec.ts` checks strangers on `/` and an unknown address, not on `/fodsel/<id>`. `e2e/page.spec.ts` ("a reload keeps
the page...") does type the code on `/fodsel/2`, so the code screen there is covered; that the source holds no name is
shown only by the run above.

## Checks run

- `pnpm install --frozen-lockfile && pnpm build` at the head: passes.
- `playwright test open page actions`: 27 passed. The rest of the suite and `tsc` were not run by this reader.
- `curl` against the built server, as described above.

## Skills

- `security.md` with `security-review/security-review.md`: ran, inline. None skipped.
