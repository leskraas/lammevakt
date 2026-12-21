# Usage

The factory shares the Claude subscription's five-hour and weekly limits with
everything else the owner does. Each lap it reads how much is used, and
`conductor.py` decides whether the factory **holds**.

## Read it

1. `get_session` (`claude-code-remote`), with no `session_id`: `ccr.id` is
   this session's id. Every session on the account sees the same limits.
2. `list_events` with that `session_id`, `kinds: ["rate_limit_event"]`,
   `limit: 100`. A long turn can push the event off the newest page: while
   `data` is empty and `has_more` is true, call again with `before_id` set to
   `first_id`, at most five times.
3. Write what the last call returned, as it came, to `$S/usage.json`. When no
   event came back, write the `get_session` result instead: it carries only
   the limit's status, so `rejected` holds all work and `allowed_warning` only
   new work.

Done when `$S/usage.json` holds a `list_events` or `get_session` result from
this lap.

## Leave it on the log issue

`usage-log` writes the reading to the log issue as an `agent:usage` marker
(`five-hour`, `seven-day`, their resets, `overage`, `at`), so a reader
outside the session, such as a control panel over several repos and
accounts, can show it: Pro and Max have no API for their limits. It writes
only news: the first reading, a window that moved five points, or a reading
an hour old. An unknown reading writes nothing, so a reader treats a marker
over an hour old as unknown. It decides nothing; the hold below does.

## When the factory holds

Finishing comes before starting. With `r` as `usage-reserve`:

`hold` stops all work but merges, until the window resets, when:

- the five-hour or the weekly window is used to `1 - r` or more;
- a window reports `rejected`;
- the account is spending extra usage.

`hold_new` stops **new work** (an issue no run has touched, and the scans)
and lets started work run on, when:

- the weekly window is ahead of the week's **pace**: `1 - r` times the share
  of the week gone (at least one day's share). It lifts when the pace catches
  up. With `usage-pace: off` the weekly window never holds for its pace, only
  at `1 - r`; the five-hour window, a refusal and extra usage hold as above.

Every `hold` is also a `hold_new`. A window past its reset counts for nothing.
Merges always run. With no usage file, no `rate_limit_info` in the events, or
a file the conductor can't read (`usage.error` says why), nothing holds:
`unifiedWindows` is what Claude Code reports today, not a public API, and the
factory falls back to stopping when a limit stops a subagent.

## Extra usage

The factory spends only what the subscription includes. A hold keeps it from
starting near a limit, but a running batch can cross the limit before the next
read, so only the account rules extra usage out: the owner sets its extra
usage limit to zero (claude.ai, Settings, Usage). `usage.overage` is `off`
when the account refuses extra usage and `unknown` when the events don't say.
When it is `on`, the report carries one line: extra usage is on for this
account, and only turning it off guarantees the factory never spends it.
