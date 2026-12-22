# Security reader: PR #46 at 1ac9d8d (closes #41)

**No findings.** No candidate scored 8 or more, and nothing in part 2 fails.

Range: `git diff origin/main...1ac9d8d83eba95166a8e52d83bf24c5285b538bf` (3 files, +43, 2 commits).

## What the change does

`Session._on_dtp_connection` (`pocs/fjosopptakeren/receiver/receiver/ftp.py:158`) drops the finished active-mode connector as soon as the upload owns its socket. Before, the connector kept the old file descriptor number, and closing it later unregistered whichever login had been given that number. Read against pyftpdlib 2.2.0 (`handlers/ftp/control.py`, `dispatchers.py`, `data.py`, `ioloop.py`): the cause in the code comment is right, and `PORT`/`EPRT` is the only path that sets the connector.

## Candidates, each scored against the false-positive filter

| Candidate | Result | Score |
|---|---|---|
| The dropped connector leaves a data socket nobody closes | No. The upload owns the same socket, and session close, `ABOR`, `QUIT`, a new `PORT` or `PASV`, and re-login each handle `data_channel` themselves. An attempt that fails or times out never reaches the override and closes itself. | 1 |
| Active mode as a relay to other hosts (FTP bounce, SSRF) | Unchanged. The receiver sets neither `permit_foreign_addresses` nor `permit_privileged_ports`. Run: `PORT` and `EPRT` to another address and `PORT` to port 22 all get `501`. | 1 |
| A re-login during an active upload stores the picture under the wrong camera | No. `USER cam-2` during a `cam-1` upload now lets the upload finish (before, it was cut off), and the picture is stored under `cam-1`, the account that sent it. | 1 |
| One login still able to silence another | Not reproduced. See the runs below. | 2 |

## Runs (localhost, made-up accounts)

- Full suite at the head: 20 tests, OK.
- `test_20` with the override removed: 6 of 6 subtests error. With it: none.
- During a half-sent active upload, the old login ended by `ABOR`, close, re-login, `QUIT`, new `PORT` and `PASV`: four other logins (`cam-1` and `cam-2`, opened before and after) all answered `200` each time. This probe also passes without the override, so it shows no regression rather than proving the fix; `test_20` is the proof.

## Categories checked

- **Built-in review:** input validation (path traversal, SQL and command injection), authentication and authorization (session handling, account separation), crypto and secrets, injection and code execution, data exposure (no new log line; no password or picture in the diff).
- **Part 2:**
  - Guards: no guard file touched; the test file only gains a test.
  - Supply chain: no dependency change; `pyftpdlib==2.2.0` stays pinned, which matters because the override uses a private method. `test_20` would catch an upgrade that breaks it.
  - Agent instructions: the new block in `docs/agents/verify/features/receiver.md` uses only the standard library, `127.0.0.1` and the made-up `qa-password`, and fetches nothing.
  - Workflows, CSRF and CORS: not touched.

## Skills

- `security.md` and its copy of the built-in security review: run inline, both phases, no subagents, as briefed.
- Built-in `/security-review`: not called; `security.md` says to use the copy.
