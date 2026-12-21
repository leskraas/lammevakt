# Fixes

One section per `fix` value that `readiness.py check --json` prints. `$O`,
`$C`, `$L` and `$S` are as SKILL.md defines them.

## `labels`

`$C labels <owner>/<repo>` creates every missing `agent:*` label.

## `migrate` (the `legacy-labels` line)

The repo still has the labels of the factory before ADR-0011. First ask
whether a session still runs the old `/factory` on this repo, and wait until
it is done: moving labels under it breaks its run. Then run
`$C migrate <owner>/<repo>`: it moves each open issue's `factory:<stage>` to
`agent:<task>` (build, review and QA onto the issue's PR),
`factory:waiting-human` to `agent:needs-human`, and the PR label `factory` to
`agent`. Old `ask-po` and `ask-dev` issues stay for the human to close.
Delete the old labels only when the human says so.

## `local`

The path is git-ignored in this clone. Make the `pr` change below in the
clone and leave it uncommitted; for `agent-rules`, add the missing rules
(as [wizard.md](wizard.md), "Agent rules", lists them) to `CLAUDE.local.md`
and show them to the human first. Say in the report that the setting is this
person's alone: a teammate runs `/factory-setup` in their own clone.

## `pr`

One PR from branch `factory-setup`. When
`gh api 'repos/<owner>/<repo>/pulls?head=<owner>:factory-setup&state=open' --jq '.[0].html_url'`
prints a PR, push to it; else open one with
`gh api -X POST repos/<owner>/<repo>/pulls -f head=factory-setup -f base=<default branch> -f title=<title> -F body=@<file>`.
One change per red check; the `factory` block is in `docs/agents/factory.md`,
in the format of `factory`'s [config.md](../../factory/references/config.md).

- **`tracker`**: write `tracker: <value>` (and `tracker-dir` when it isn't
  `.scratch`). When `docs/agents/issue-tracker.md` is missing, write it as
  `bredvid-engineering:setup-matt-pocock-skills` does: its GitHub template
  for `github`; for `local` its local-markdown template, plus a line that the
  factory's own files sit in `<key>-<slug>/factory/` (config.md, "A local
  issue"). An existing `issue-tracker.md` stays as it is.
- **`merge-method`**: `merge-method: <value>`, or the allowed method the
  human chose.
- **`schedule`**: `schedule: hourly` when the human wanted the scheduled
  task, else `schedule: none`.
- **`roles`, `autonomy`, `capacity`**: write or complete the `factory` block
  with the human's settings ([settings.md](settings.md)):
  - `po`, `dev`: logins without `@`, each checked with
    `gh api repos/<owner>/<repo>/assignees/<login>` (it succeeds only for
    someone a wait can be assigned to). Leave out a role the human can't
    name yet; its waits go to `fallback`, which defaults to
    `gh api user --jq .login`.
  - `human-paths`: the guard files the agent rules list (`$O guarded` reads
    the same list) whose change reaches past the repo or rewrites the
    agents' rules: CI workflows, infrastructure, database roles, registry and
    package config, `AGENTS.md`, `CLAUDE.md`.
  - `human-edits`: guard tests and lint config, so a new guard test merges
    while an edited or removed one waits.
  - `serial`: `qa` and `design-scan` (and `usage-scan` when `scans` lists
    `usage`) when the verify guide starts the app on fixed ports.
  - `start`, `check`, `regenerate` from the README, `package.json` and CI
    when the repo has them; `deploy-check` only when a command builds and
    starts what the repo deploys.
  - `schedule`, `phase`, `door-paths`, `merge`, `scans` as settled.
- **`design`**: `design: <value>`, with `value` from the check.
- **`guard`**: copy `scripts/guard.py` from this skill unchanged to
  `.claude/hooks/factory-guard.py`, and add `GUARD_HOOK` from
  `scripts/readiness.py` to `hooks.PreToolUse` in `.claude/settings.json`,
  keeping every other setting. Write `prod-urls` in the `factory` block from
  the human's answer. The hook holds in every phase: it blocks `.env*`
  reads, `--no-verify`, force pushes, `npx`, `pnpm dlx`, `yarn dlx` and
  `bunx` without an exact version, and any `prod-urls` entry. Both files are
  guard files in most repos, so `$O guarded` usually sends them to the
  wizard.
- **`glossary`**: draft `GLOSSARY.md` from the README and the code's domain
  terms with `bredvid-engineering:domain-modeling`.
- **`vision`**: draft `docs/product/vision.md` in the format and from the
  sources of `factory-propose` step 2, marking every inference "(draft:
  assumed)". The PO owns it: say in the PR body that it is their draft.
- **`adrs`**: draft ADRs in `docs/adr/` for decisions the code already shows
  (stack, data store, hosting) with `bredvid-engineering:domain-modeling`,
  each marked as recorded after the fact.
- **`verify`**: write `docs/agents/verify/` as [verify.md](verify.md) says,
  and prove it once before you commit.

## `issue` (the `tests` and `playwright` lines)

Building the test foundation is the factory's own first task. Look for an
open issue with `<!-- factory-setup:test-foundation -->`:
`$L 'repos/<owner>/<repo>/issues?state=open' | jq -r '.[] | select(.pull_request == null and (.body // "" | contains("factory-setup:test-foundation"))) | .html_url'`.
When there is none, open one asking for what the red lines name (tests,
Playwright or both), with that marker as the body's last line:
`gh api -X POST repos/<owner>/<repo>/issues -f title=<title> -F body=@<file>`.
Leave it unlabelled: a human starts the factory on it with `agent:spec`.

Under `tracker: local`, look with
`grep -rl factory-setup:test-foundation <tracker-dir>/*/factory/issue.md`,
and open it with `$C new <owner>/<repo> --title <title> --body-file <file> --me <login>`,
which numbers it `local-<n>`.

## `wizard`

Nothing here: SKILL.md step 5 turns the line into a wizard stage.
