# Spec reader: PR #46 against issue #41

**Result: no findings** (critical 0, high 0, medium 0, low 0). Head `1ac9d8d83eba95166a8e52d83bf24c5285b538bf`.

## The issue's requirements

| Asked for (issue #41) | At the head | Shown by |
|---|---|---|
| "the new session gets no answer to its next command" after an active upload, when the old session ends by "`QUIT` or closing the socket" | Fixed | The issue's own `repro.py`. Without the fix: both active lines `NO ANSWER in 8 s (TimeoutError)`. With it: both `200 Type set to: Binary.` |
| `PORT`/`EPRT` | Both work | ftplib sends `PORT` in the test and `repro.py`. My `EPRT` upload with three later logins: timeout without the fix, `226` for all with it |
| "Passive mode is unaffected" | Still so | `repro.py` passive lines are `200` with and without the fix. Active then passive on one login: timeout without, `226` with |
| Decision: "in the receiver's own session class, keeping active mode, because one small override fixes every case" | Followed | One override, `Session._on_dtp_connection`, `pocs/fjosopptakeren/receiver/receiver/ftp.py:158`. No refusal of `PORT`/`EPRT`, no patched pyftpdlib |

## Cause

The issue left it open ("a suspect is the old session closing a file descriptor the new one has reused"). Reading pyftpdlib 2.2.0 supports that suspect:
`ActiveDTP.handle_connect` hands its socket to the upload, but the session keeps the connector in `_dtp_connector`. `_shutdown_connecting_dtp` closes it later, and `AsyncChat.del_channel` unregisters by the stored number `_fileno`, which can be another login's by then.
The fix drops the reference when the data connection opens. A connector still connecting, refused or timed out never reaches the override, so it is closed as before.

## The new test

`test_20_...` (`tests/test_receiver.py:405`):
- Without the override (a copy of the receiver with only that method removed): 3 of 3 runs failed, all 6 subtests with `TimeoutError`.
- With it: 5 of 5 runs passed.
- Full suite at the head: 20 tests, OK, with `-W error::ResourceWarning`.

## Other cases tried at the head, all good

- Active `EPRT` with no `STOR`, then the login closes: later logins get `226`.
- `USER`, `ABOR`, `QUIT` and `STAT` in the middle of an active upload: the expected answers, and later logins get `226`. `USER` mid-upload timed out without the fix and now ends in `226`.
- Nobody listening on the camera's data port: `425`, and later logins get `226`.

## Scope

- The "upload again" subtests go past the issue's steps, but it is the same fault by the same route (`PORT` also calls `_shutdown_connecting_dtp`). Not scope creep.
- The issue does not ask for the addition to `docs/agents/verify/features/receiver.md`; it documents how to verify this fix. Its script run as written: four lines ending in `226`, 0.9 s in total, as the text says. Without the fix it times out.

## Notes, not findings

- The issue says "another account (`cam-2`) still gets answers". Without the fix the `cam-2` subtests also time out, so the fault was wider than reported. The fix covers both accounts.
- `EPRT` has no test of its own. It shares the code path with `PORT` (`_make_eport`), and I checked it by hand.
- Not tested: a real camera, or the receiver on its VM.

## Skills

- Loaded: `bredvid-engineering:code-review`, Spec axis only, inline, no subagents.
- Skipped: none.
