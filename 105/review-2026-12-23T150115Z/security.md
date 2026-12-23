# Security reader: leskraas/lammevakt#105 (closes #90)

Head `02619f0`, range `git diff origin/main...HEAD` (15 files). Read by one reader inline: no subagent tool was
available, so both phases of the built-in review were run in turn. Code was read, nothing was executed.

**Findings: 0**

## Part 1: the built-in review

| Category | What was checked | Result |
| --- | --- | --- |
| SQL injection | The two changed/new queries in `pocs/fjosopptakeren/receiver/receiver/store.py`, `day()` (`before`, `of_day`) | `camera` and `start` are bound parameters. `camera` is also held against `settings.cameras` in `web.py` before the call, `start` is the receiver's own clock |
| Authentication, authorization | `/cameras/<camera>/day` in `receiver/web.py` | The key is still checked in `parse_request`, before method and address. The route pattern is unchanged. `test_4` still asks `/day` without the key and expects the same 401. Both gap queries filter on `camera`, so no gap comes from another camera |
| XSS | `src/dayLine.tsx`, `src/routes/natta.tsx` | React text, `className` from a fixed set, and `style` / `aria-label` built from numbers. No raw HTML. Gap times go through `Date.parse` and a NaN check in `src/api.ts` |
| Secrets | The whole diff, `src/receiver.server.ts` | No key, password or address added. The receiver's key stays in the server module |
| Data exposure, logging | The new `gaps` field, log lines | Only times, no file names or ids. No log line added. See candidate 1 |
| Path traversal, command injection, deserialization, crypto | The whole diff | No such code added in the app or the receiver |

### Candidates dropped (score under 8)

1. **`gaps` reaches the browser through the `day` server function, which has no login** (`src/api.ts:33`). Score 2.
   The same function on `main` already gives the picture times and ids to anyone who has the address, and gaps can
   mostly be derived from them. Known and documented: `pocs/fjosopptakeren/README.md` says "Do not put the page online
   yet" until the farm's access code is built. Not added by this PR.
2. **`day()` now reads every picture time of the day into memory** (`receiver/store.py`, `of_day`). Score 1.
   Resource use, which the built-in excludes. Needs the key, or the page, and uploads are capped at 60 a minute per camera.

## Part 2: what the built-in leaves out

| Item | Touched | Result |
| --- | --- | --- |
| Guards | No guard file in the diff (`.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md`, `docs/agents/factory.md`) | The one limit raised is the size of Natta's answer in `docs/agents/verify/README.md` (20 kB, up to 34 kB when every picture has a gap around it). Not a named guard and not a security limit, and issue #90's `## Decisions` allows it in those words. No security test removed or loosened: the changed assertions in `test_23` and `natta.spec.ts` follow the new field and the new rows |
| Supply chain | No manifest or lockfile changed | No new dependency: `pairwise` is Python's standard library |
| Workflows | None | Not touched |
| Agent instructions | `docs/agents/verify/README.md`, `features/natta.md`, `features/receiver.md` | The fill script takes more arguments, parses them with `int()`, and writes only to the local `$QA_DIR/data`. No download, unpinned code, secret, production address or skipped guard |
| CSRF and CORS | No state-changing request, no header changed | `day` stays a read |
| Repo rule: barn pictures and camera secrets | No binary or picture file in the diff | Tests draw their own pictures |
