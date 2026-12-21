# Verification guide

How QA starts the app, drives it as a user does, and captures evidence.
Setup writes it once per repo in `docs/agents/verify/`; the developer keeps
its feature map current. Write it for an agent that has never seen the app
and reads it cold, mid-task. It lives under `docs/agents/`, not
`.claude/skills/`, because `.claude/**` is a guard file.

Adapted from `create-verification-skill` and `maintain-verification-skill` in
pstack ([cursor/plugins](https://github.com/cursor/plugins/tree/main/pstack),
MIT, © 2026 Lauren Tan).

## 1. Learn the app from the repo

Answer from the code; ask the human only what you can't observe.

- **Surface**: what a user touches (web UI, CLI, API). Pick the main one and
  name the rest.
- **Run**: the repo's own dev command (package scripts, Makefile, README),
  with ports, env vars, seed data and auth.
- **Drive**: the repo's Playwright setup and specs first; else Playwright for
  web, a PTY for a CLI, plain HTTP for an API. A repo without Playwright gets
  none from setup: drive with one pinned outside the repo (the cloud image's
  global copy, `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`), and say in the
  guide that the repo's own replaces it.
- **Observe**: screenshots, terminal output, response bodies, logs, exit
  codes, database state.
- **Isolate**: when the dev command uses fixed ports or a shared database
  volume, build QA's own instance from the repo's overrides (env vars for
  ports and database URL, a separately named container) and prove it runs
  beside a normal dev instance. With no override, say so in the guide, and
  QA drives no shared instance.

When the checkout doesn't build or start as it is, report exactly what fails
and stop: a guide written against a broken base teaches wrong steps.

## 2. Write `docs/agents/verify/README.md`

Every section holds what you found in this repo, no placeholders:

- **Launch**: the exact command, from an empty data dir with migrations and
  seed data; how to tell the app is ready to use, not just answering; how to
  stop it.
- **Doctor**: one read-only check that the running instance is worth
  driving: process up, the right build (for a dev server on the working
  tree: branch, commit and `git status`), the port is ours.
- **Drive**: the recipe with this repo's real selectors and routes, by stable
  handles (roles, labels, `data-testid`, routes) over coordinates.
- **Evidence**: what to capture, in a directory outside the repo set by one
  env var with a default. The proof standard: the real user path (no
  test-only endpoints or internal setters); the action and the state after
  it; side effects (rows written, requests sent) as well as the screen; mocks
  only where production already isolates the external system.
- **Budgets** (`## Budgets`, which `readiness.py` checks for): the qualities
  QA measures every run (`factory`'s `references/qualities.md`, "Budgets"),
  each with its command and limit. For a web UI start with data requests per
  navigation (a Playwright walk of the main flow there and back, counting
  `page.on('request')` to the app's data endpoints, the return within the
  cache window), axe findings (`serious` and `critical`) and console errors;
  add bundle size or queries per request when the repo can measure them. Set
  each limit from what the app does today, and say so, so no one takes a bad
  number for the target.
- **Cleanup**: stop what you started by pid, never by process name. A dev
  command that starts a process tree (pnpm, npm scripts) doesn't pass signals
  on from `$!`, so record the pid of the process owning the port's listener,
  or its launcher. Cleanup removes instances and scratch state and keeps the
  evidence.

## 3. Seed the feature map

Write `docs/agents/verify/features/<feature>.md`, in the language of the
repo's docs, for the three to five main user-facing features in routes, menus
and docs. Each answers from the user's side, under these headings, in
English so QA finds them in any repo:

- `## Sub-features`
- `## How to get to it`
- `## Driving it with Playwright` (or the repo's harness)
- `## Gotchas`: a precondition the seed data lacks, as the reason the
  journey fails. The journey stays as strict as the feature.

## 4. Prove it before the PR

Run the guide end to end once: launch, doctor, drive one mapped feature,
measure every budget, capture evidence, clean up, and check the evidence
survived cleanup. Fix what fails, cleaning up after each failed try. Put the
commands and their output in the setup PR body, and publish the screenshots
as an artifact the PR links to. Done when one run passes every step.

In a cloud session, Docker first needs its daemon
(`nohup dockerd >/tmp/dockerd.log 2>&1 &`), and images from a mirror when
Docker Hub answers `429 Too Many Requests`
(`docker pull mirror.gcr.io/library/<image>`, then `docker tag` to the
repo's name). Put both in the guide's Launch section when the repo needs
Docker.

## 5. Usage and personas, for the usage scan

Only when the human wants the usage scan (`scans` lists `usage`): it reads
both, and does nothing without them (`factory`'s `tasks/usage-scan.md`).

**`## Usage`** in the README, when the product records its own use. Write
what the project has; leave out a line it lacks and say so:

- **Read**: the one command that prints the aggregates as JSON for a
  period, such as `pnpm usage:read --from <date> --to <date>`. Read-only,
  aggregates only, written and reviewed in the repo. When it reads
  production, its credential is a secret the cloud environment holds for
  the host, and the command names no `prod-urls` host. It is the only call
  to production an agent makes, so `AGENTS.md` names it as the exception.
- **Shape**: what it returns, such as counts per event per day, funnels for
  the main flows, no-hits by kind, errors and refusals, task durations, each
  with real and synthetic apart. Never field content or names.
- **Coverage**: where the read says how many people it covers and how many
  use the product. Prefer recording per person by opt-in: the data then
  covers only those who said yes.
- **Since**: when recording began, and how long events are kept.
- **Synthetic marker**: how a session says it is synthetic, so the app
  records it apart and asks it no consent: by default the header
  `X-Synthetic-User: <run id>` on every request; or the project's own query
  flag or cookie. Name the non-production environments that honour it.

**`docs/agents/verify/personas.md`**, three to five personas, each a
fictional person whose login is a seeded test user, never a real one:

```markdown
## <Persona name>

- **Who**: <role, what they use the product for, how often>
- **Knows**: <the domain words they use; how well they know the product>
- **Wants**: <what matters to them>
- **Login**: <the seeded test user>
- **Width**: <390 or 1440>

### <task-id>: <the task in the persona's words>

- **Start**: <the start page's path, and the seed data it needs>
- **Done when**: <what the screen shows>
- **Par**: <the actions someone who knows the product needs>
- **Limit**: <actions before giving up; three times par by default>
```

Write each task the way the persona would say it, in the product's words
and without the path to it, such as «register a new opportunity for a
customer that doesn't exist yet». Cover the main flows `## Usage` funnels.
Prove one task as `factory`'s `tasks/user-test.md` says before the PR.

## Keeping it current

The developer adds or updates a feature file in the PR that adds or changes
a user-facing feature. QA names any criterion it drove without a feature
file, so the next round adds one.
