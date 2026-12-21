---
name: factory-setup
description: "Check whether a repo is ready for the factory: one green or red line per check, a PR for what an agent may fix, a wizard for what only a human can do. Safe to rerun as a health check. Takes `<owner>/<repo>`."
disable-model-invocation: true
---

You check one repo for `/factory` and fix what an agent may fix. Every run is
safe to repeat: a repo that passed before ends with every line green and
**nothing changed** (no PR, no labels, no wizard).

`scripts/readiness.py` makes every judgement: which checks pass, each fix,
and which paths are guard files. You gather the facts, run it, and carry out
the fixes it names.

- `$O` is `python3 <base directory>/scripts/readiness.py` (`$O --help` lists
  its commands); it needs the `factory` skill beside this one.
- `$C` is `python3 <base directory>/../factory/scripts/conductor.py`, and
  `$L` is `$C list`, which prints every page of a REST listing as one JSON
  list.
- `$S` is a fresh scratch directory.

Write `$O`, `$C` and `$L` in full in every command; from the repo root they
are `python3 .claude/skills/<skill>/scripts/<script>` when the project
carries the skills in `.claude/skills/`.

## 1. Get the repo

The argument is `<owner>/<repo>`. GitHub is `gh api` REST only, and lists go
through `$L`: a cloud session blocks GraphQL (`gh label list`,
`gh issue list`, `gh pr list/create`, `gh repo clone`) and
`gh api --paginate` ([references/runtime.md](references/runtime.md)). The
default branch is `gh api repos/<owner>/<repo> --jq .default_branch`. Work in
the current directory when it is a clone of the repo, else
`git clone https://github.com/<owner>/<repo> $S/repo`. Read `AGENTS.md`,
`CLAUDE.md` and `docs/agents/*.md`; their rules bind you: guard files stay
untouched, hooks always run, dependencies get exact versions.

## 2. Gather the facts

Write `$S/facts.json` with these eight keys:

- `labels`: `$L 'repos/<owner>/<repo>/labels' | jq '[.[].name]'`
- `apps`: `gh api repos/<owner>/<repo>/commits/<default branch>/check-suites --jq '[.check_suites[].app.slug] | unique'`
  (an app shows once it has made a check suite on that commit; the Claude
  GitHub App is `claude`).
- `environment`: `cloud` when `$CLAUDE_CODE_REMOTE` is `true`, else `local`.
- `playwright`: `absent` when no `package.json` in the repo depends on
  `playwright` or `@playwright/test`. Otherwise install the dependencies as
  the README says and run, from the repo root,
  `NODE_PATH= node -e "require('playwright').chromium.launch().then(b => b.close())"`
  (`@playwright/test` when only that is a dependency): `true` when it
  launches, else `false`. The empty `NODE_PATH` hides the cloud image's
  global Playwright, so only the repo's own counts.
- `design`: `holds` or `fails` from the `/design` probe in an interactive
  session ([references/design-probe.md](references/design-probe.md)); `null`
  in a headless or cloud run.
- `legacy`: `$C migrate <owner>/<repo> --dry-run | jq '.moved | length'`
- `issues`: `gh api repos/<owner>/<repo> --jq .has_issues`
- `merge_methods`: `gh api repos/<owner>/<repo> --jq '[(if .allow_merge_commit then "merge" else empty end), (if .allow_squash_merge then "squash" else empty end), (if .allow_rebase_merge then "rebase" else empty end)]'`

Done when `$S/facts.json` holds all eight keys.

## 3. Check

Run `$O check <repo dir> --facts $S/facts.json` and show its lines to the
human exactly as printed; run it again with `--json` to plan the fixes. A
red line names its fix; a `–` line was skipped and says why.

Then settle with the human every setting the config doesn't answer yet:
tracker, autonomy, phase, merge, scans, capacity and the scheduled task, as
[references/settings.md](references/settings.md) says. Recommend an answer
for each, with a one-line reason; the human decides.

When no line is red and the scheduled task is not wanted now (or the tracker
is `local`), the repo is ready: say so and stop, changing nothing.

## 4. Fix what an agent may fix

For each red line, carry out its fix as
[references/fixes.md](references/fixes.md) says under the line's `fix`
(`labels`, `migrate`, `local`, `pr`, `issue`) and, for `pr`, under its
check. All `pr` changes go into one PR from branch `factory-setup`.

Before you commit, run `$O guarded <repo dir> <every path you changed>`, take
every path it prints out of the PR, and hand it to the wizard. Let every hook
run. Write the PR body with `bredvid-engineering:pr`, listing every red line
it fixes.

Done when every red line with a fix other than `wizard` is fixed, filed or
handed to the wizard.

## 5. Wizard for what only a human can do

Stages: every red line with `fix: wizard`, every path `guarded` held back,
and the cloud environment and scheduled-task stages when the human wanted the
scheduled task in step 3. Build the wizard with `bredvid-engineering:wizard`
from the journeys in [references/wizard.md](references/wizard.md), in that
file's order, with `<owner>`, `<repo>` and the default branch filled in. Save
it as `$S/factory-setup-wizard.sh`, outside the repo, and tell the human to
run `bash $S/factory-setup-wizard.sh`.

## 6. Report

Show the check lines again, then what happened: the PR URL, files written in
the clone without a commit (`local` fixes, this person's alone), labels
created, the issue opened, the wizard's path. End with the **handoff** from
`/factory`'s [references/handoff.md](../factory/references/handoff.md).
**You** lists what remains, in order:

1. Merge the setup PR, run the wizard, then `/factory-setup <owner>/<repo>`
   again.
2. On a green repo, the first piece of work: put `agent:spec` (or
   `agent:explore` for a rough idea) on an issue, then type `/factory`, or
   wait for the scheduled task under `schedule: hourly`. Under
   `tracker: local`: `/factory <KEY>` with a ticket's key, such as
   `/factory SEAL-522`.
