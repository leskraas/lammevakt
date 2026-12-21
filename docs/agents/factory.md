# The factory

Settings for `bredvid-factory` in this repo. `agent:<task>` labels on issues
and PRs ask for work, and `/factory` runs it; `/factory-setup leskraas/lammevakt`
checks the setup. The `factory` block at the bottom is the project's
settings, read by `conductor.py config`; the keys are in
`.claude/skills/factory/references/config.md`.

## It never runs on its own

The owner does not want the factory to spend this subscription unattended.
So, until the owner says otherwise in this file:

- `schedule: none`. No scheduled task, trigger or routine runs `/factory` or
  `/factory-dispatch`.
- `/factory-dispatch` is not installed in `.claude/skills/`.
- The factory runs only when the owner types `/factory <issue>` (or
  `/factory --scan <scan>`) in a session, and only on that session's account:
  the private jbg5762 Claude account.
- No agent may create a schedule, trigger, routine or loop for it, even when
  a task, a retro or a scan proposes one. Propose it in an issue instead.

## Skills

The factory and the skills its tasks read live in `.claude/skills/`, copied
from one commit of Bredvid/skills so one session never mixes versions:
`c5ee4b20` (2026-12-12, bredvid-factory 3.34.0), the same copies as M8. Use
these copies, also when the plugins are loaded. Where a task says to read a
skill in a `bredvid-*` plugin, read `.claude/skills/<name>/SKILL.md`.

- `code-review` is `bredvid-code-review` (Bredvid/skills `skills/code-review/`
  with only `name:` changed), never the built-in `/code-review`.
- Emil's prototype is `.claude/skills/prototype-ui/`; Matt's is
  `.claude/skills/prototype/`.

To update, copy the same folders from a newer Bredvid/skills commit and
change the commit above. Copy `skills/factory-setup/scripts/guard.py` to
`.claude/hooks/factory-guard.py` unchanged at the same time.

## This project's choices

- **Phase `poc`: quick and bold.** Each POC proves its idea end to end at the
  first farm, as the quickest thing that shows it working. Shortcuts are
  `Debt:` lines, the first work when a POC moves to a durable stack.
- **Supervised, merged by a human.** `autonomy: supervised`, `merge: human`:
  the spec, every one-way door and every merge wait for the owner.
- **One POC at a time.** `wip: 1`, `parallel: 1`. The next POC waits for the
  owner's verdict on the last (ADR 0001).
- **Who decides.** A choice that costs money, needs an account, touches the
  farm or the farmer's camera settings, or is costly to change later waits
  for the owner. The owner creates every account and key (Oracle, Vercel,
  Neon, phone service); no agent does.
- **The owner sees the sketch first** (`preview: on`): when design goes
  forward, the owner answers on a link before implement starts.
- **The farm is real.** Pictures come from a real barn with people in it
  sometimes. Never commit pictures, camera passwords or FTP credentials;
  tests use generated or clearly labelled sample images.
- **Deadline.** Lambing at the first farm starts around 1 April 2027; POC 1
  (issue 1) should run there in February.
- **Scans off for now** (`scan-every: 0`). Run one by hand with
  `/factory --scan <scan>`.
- **GitHub Actions minutes are scarce** (a private repo on the free plan).
  The factory's `check` runs in its own session, and Vercel builds previews
  outside Actions, so CI stays minimal: at most one workflow, on
  `pull_request` only, with a `paths` filter, `concurrency` with
  `cancel-in-progress`, a short `timeout-minutes`, and no e2e or browser
  jobs. No workflow exists yet. `/factory-setup` will show "CI runs the
  tests" red; that is accepted.
- **`check`** runs `scripts/check-pocs.sh` (every folder under `pocs/` with a
  `package.json`; pass a folder name to check one). `start` is set when the
  first POC exists.
- **Hosting**: ADR 0002 (Vercel Hobby and Neon free tier for the app, our own
  FTP receiver on a free VM). `prod-urls` is filled in when the first POC has
  a production URL.

```factory
tracker: github
autonomy: supervised
phase: poc
merge: human
merge-method: squash
budget: 3000000
usage-reserve: 30%
usage-pace: week
wip: 1
parallel: 1
build-parallel: 1
schedule: none
scan-every: 0
preview: on
design: prototype
po: leskraas
dev: leskraas
fallback: leskraas
check: scripts/check-pocs.sh
human-paths: .github/, .claude/, AGENTS.md, CLAUDE.md, GOAL.md, docs/agents/factory.md
models: update-branch=sonnet, qa=sonnet, *=opus
effort: update-branch=medium, qa=medium, implement=medium, *=high
```
