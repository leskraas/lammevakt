# Security: PR #67 (issue #59)

Range `origin/main...HEAD`, head `50eb317`. Read cold: issue #59, the diff, the rules digest. The missing access code belongs to #16 by the spec, so it is not a finding here.

**Result: PASS. No findings** (none scored 8 or more, and no part 2 item fails).

Ran in a copy under `run/tmp-security/`, on the built app, with a stub receiver for the odd cases and the real receiver for the e2e test. I ran both phases of the built-in review myself, without subagents.

## Part 1: the built-in review

Categories the diff touches: input validation (path traversal, SSRF), secrets, data exposure, XSS. It has no SQL, shell, deserialisation, crypto or session code. The one subprocess use is in the e2e test, with fixed arguments.

| Candidate | What was checked | Score | Call |
| --- | --- | --- | --- |
| The key reaches the browser: `pocs/fjosopptakeren/src/receiver.server.ts:9`, `src/api.ts:7` | `.output/public` has no `RECEIVER_`, `askReceiver`, `authorization` or `process.env`. With the receiver down, redirecting, or the key malformed, the browser gets only «No answer», and the picture route an empty 502. | 1 | Dropped |
| The key reaches the app's log: `src/receiver.server.ts:13` | Node's fetch quotes a bad header value in its error; the check on line 6 stops a malformed key before fetch. With a key holding a newline, and with a dead or redirecting receiver, the log held 0 matches for the key. | 1 | Dropped |
| The key follows a redirect to another origin: `src/receiver.server.ts:9` | A 302 to another port arrived without `Authorization`. | 1 | Dropped |
| Path traversal or SSRF through `/bilde/$id`: `src/routes/bilde.$id.ts:10` | `../../../admin`, `../newest`, `\\evil.com`, `a?b#c` and CRLF, percent-encoded, each stayed one encoded segment under `/cameras/cam-1/pictures/`. A bare `%2E%2E` got 400 from the app. The host never changes. The receiver matches one segment and does not decode it. | 1 | Dropped |
| XSS through a stored picture: `src/routes/bilde.$id.ts:12` | The type is always `image/jpeg`, whatever the receiver says (an SVG with a script came back as `image/jpeg`). React escapes the rest; no `dangerouslySetInnerHTML`. | 1 | Dropped |
| The receiver's answer leaks: `src/api.ts:8` | `.json()` runs outside `askReceiver`'s `try`, so a 200 that is not JSON sends the browser about ten characters of it (`Unexpected token '<', "<html>inte"...`). Needs a broken proxy in front of the receiver, and never holds the key. | 2 | Dropped |

## Part 2: what the built-in leaves out

1. **Guards.** No guard file is in the diff. `scripts/check-pocs.sh` is unchanged; `check` still runs the receiver's tests and adds build, `tsc` and Playwright. The key test (`e2e/newest.spec.ts:41-46`) is a real guard: it passes at the head and went red when I leaked the key in the server function's answer, a picture header, the first HTML, a script and the log. For the four browser leaks, the failure did not print the key.
2. **Supply chain.** All 13 direct dependencies have exact versions. 170 packages in the lockfile, each with an integrity hash, no git or tarball sources. Against `pocs/fodselsuret/pnpm-lock.yaml`, only `@axe-core/playwright` 4.14.1, `axe-core` 4.14.1 (both for the Access criterion) and `env-runner` 0.3.14 (nitro's) are new; their hashes match the registry. No shared package has a different hash. `pnpm audit --prod`: no known vulnerabilities. `pnpm exec playwright install chromium` uses the locked version.
3. **Workflows.** None in the diff.
4. **Agent instructions.** `docs/agents/verify/features/newest-picture.md` and the guide's README: made-up keys, `127.0.0.1`, generated pictures, no unpinned download, no `.env*`. The guide says to keep the app on `127.0.0.1` until the access code exists.
5. **CSRF and CORS.** The app only reads. The framework's check is on: a call to `/_serverFn/` without same-origin headers gets 403. No CORS header is set.

No secret, camera password or picture is committed; the test's `made-up-key` and `made-up` are labelled as such.

## Notes, not findings

- **For #16:** the access code must cover both `/bilde/$id` and `/_serverFn/*`, not only the page. Pictures are cached on the phone for a year (`private, immutable`), so they stay there after a code is withdrawn.
- **Gap in the key test:** it never sees a failed answer from the server function. Putting the key in the `No answer` error (`src/receiver.server.ts:14`) still passed. The code is right today; one reload with the receiver stopped, before the last check, would cover it. Low; fits a `Debt:` line under the `poc` bar.
