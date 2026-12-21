# Wizard stages

The human steps `/factory-setup` hands to a wizard, one stage per step, in
this order. Include a stage when its check is red with `fix: wizard`; **Guard
files** when the setup PR left a path out; the cloud environment and the
scheduled tasks together, when the human wanted the scheduled task. The
wizard captures no secrets and writes no `.env`: use `say`, `step`,
`open_url`, `pause` and `confirm`.

## Agent rules (`agent-rules`)

AGENTS.md is a guard file, so a human writes the rules.

- Open `https://github.com/<owner>/<repo>/edit/<default branch>/AGENTS.md`,
  or `.../new/<default branch>?filename=AGENTS.md` when it is missing.
- Add a section "Rules for agents" filling the gaps the check named:
  - one line listing every guard file as backticked globs: always
    `.github/**`, `.claude/**`, `AGENTS.md` and `CLAUDE.md`, plus the repo's
    own;
  - one line banning `--no-verify`;
  - one line requiring an exact version for every new dependency.
- Commit through a PR, then press Enter.

## Guard files (paths the setup PR left out)

For each path `readiness.py guarded` held back, print the change setup
wanted (the file or a diff) and ask the human to make it on a branch of
their own.

## CI runs the tests (`ci-tests`)

`.github/**` is a guard file.

- Open `https://github.com/<owner>/<repo>/tree/<default branch>/.github/workflows`.
- In the workflow that runs on pull requests, add a step after the build
  that runs the repo's test command; print it (for example `pnpm test` from
  `package.json` `scripts.test`).
- Print, as YAML the human can paste, what the tests need besides the
  command, from the test config and the README: a database service (for
  example a `services: postgres:` block with the image from `compose.yaml`),
  environment variables such as a test database URL, a build first. The
  step passes on its first run.
- Commit through a PR, and confirm the check runs on it.

## Claude GitHub App (`github-app`)

- Open `https://github.com/apps/claude/installations/new`.
- Choose the owner, then **Only select repositories**, and add `<repo>` or
  check it is listed. Save.
- Confirm. The next setup run sees the app on the next commit's check
  suites.

## Cloud environment setup script (`playwright`)

Include it when a cloud run found `playwright` red with `fix: wizard`, and
before the scheduled tasks. Leave it out while the repo has no Playwright
(`fix: issue`). The cloud image's Chromium matches only its own global
Playwright, so a repo pinning another version needs this script
([runtime.md](runtime.md)).

- Open `https://claude.ai/code`. In the environment selector under the
  message box, hover over the factory's environment and select its settings
  icon, or select **New environment**.
- Select **Setup script** and paste the script the wizard prints. It
  installs Chromium for the repo's locked Playwright, and exits 0 within
  about five minutes. For a pnpm repo:

  ```bash
  #!/bin/bash
  [ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
  cd "$CLAUDE_PROJECT_DIR" 2>/dev/null || true
  corepack enable || true
  pnpm install --frozen-lockfile || true
  pnpm exec playwright install chromium || true
  ```

- When **Network access** is not **Trusted**, add `cdn.playwright.dev`.
- **Save changes**. Then start a cloud session on the repo and run
  `/factory-setup <owner>/<repo>` there, which checks Playwright for real.

## The scheduled tasks

Put a `confirm` gate first: the factory runs unattended only after three
issues went through `/factory` by hand without the flow needing a fix. Each
task runs as the human who creates it, on their subscription, at the
interval from [capacity.md](capacity.md).

**The factory.** The dispatcher is a kept session, not a fresh session per
run (no clone and no session tools there; [runtime.md](runtime.md)).

- In the environment menu, copy the environment with the setup script into
  one named `<repo> dispatch`, and add the variable
  `CLAUDE_CODE_AUTO_COMPACT_WINDOW=250000`, so the dispatcher compacts itself.
- Then the agent makes the session and its scheduled task, as
  `/factory-dispatch` **Install** says, and sets `factory-environment` to the
  main environment's id. The project's `docs/agents/factory.md` authorises
  the rest: pushing the factory's branches, opening and labelling PRs,
  commenting, and merging where `merge` is `agent`.

**The review of every other PR.**

- Open `https://claude.ai/code/routines` and select **New scheduled task**.
- **Repositories**: `<owner>/<repo>`, plus `Bredvid/skills` when the repo
  doesn't carry the skills in its own `.claude/skills/`. **Environment**: the
  main one with the setup script, not `<repo> dispatch`.
- **Prompt**: `/review-pr <owner>/<repo>`.
- **Trigger**: GitHub event **Pull request**, actions **opened**,
  **synchronize** and **ready_for_review** (or every action, with the filter
  **Is draft** = false). `review-pr` skips the factory's own PRs (label
  `agent`), PRs a run holds (`agent:in-progress`) and heads it already
  reviewed.
- Save.
