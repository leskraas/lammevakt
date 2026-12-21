# The project's settings

Each project sets the factory up in `docs/agents/factory.md`, in one fenced
block tagged `factory`. `/factory-setup` writes it; `conductor.py config`
prints it with the defaults filled in.

````markdown
```factory
tracker: github
autonomy: doors
phase: build
door-paths: api=src/routes/api/**
merge: agent
budget: 6000000
usage-reserve: 10%
parallel: 3
build-parallel: 2
serial: qa, design-scan
human-paths: .github/, AGENTS.md
human-edits: test/security/
scan-every: 10
scans: architecture, design, retro
design: prototype
po: mats
dev: lars
fallback: lars
start: pnpm dev
check: pnpm check
design-lint: pnpm exec impeccable detect --json
regenerate: pnpm db:generate
deploy-check: pnpm test:image
schedule: hourly
models: qa=sonnet, update-branch=sonnet, *=opus
effort: update-branch=low, qa=medium, implement=medium, review-fix=medium, *=high
session-model: claude-sonnet-5-5
```
````

| Key | Values | Default | What it sets |
|---|---|---|---|
| `tracker` | `github`, `local` | `github` | Where issues live. `github`: GitHub Issues. `local`: one folder per issue in `tracker-dir`, for a repo whose tickets live elsewhere (Linear, Jira) or whose Issues are off. GitHub then sees only the PR, its pushes, checks and merge; labels, comments and evidence stay in the folder. A local tracker runs only by `/factory` in the clone that holds the folder. |
| `tracker-dir` | path | `.scratch` | With `tracker: local`: the folder, from the main clone's root, holding `<key>-<slug>/factory/` per issue. |
| `autonomy` | `supervised`, `doors`, `full` | `doors` | When an issue stops for a human. `supervised`: the spec, every one-way door, the merge. `doors`: every one-way door. `full`: never on purpose. |
| `phase` | `poc`, `build`, `live`, `maintain` | `build` | The bar every task builds to and the risk it takes ([questions.md](questions.md), "The bar"), and which doors in a diff hold the merge (`door-paths`). A human moves it; the retro proposes when. |
| `door-paths` | `kind=glob` pairs; kinds `migration`, `dependency`, `adr`, `api` | – | Paths counted as a kind of one-way door, beside the defaults (`**/migrations/**`, `drizzle/**/*.sql`, `prisma/migrations/**`; package manifests; `docs/adr/**`). At the merge, under `doors` and `supervised`, the phase's kinds wait: none under `poc`; a new dependency and a changed ADR under `build`; all four under `live` and `maintain`. Under `live` and `maintain`, a migration that drops, deletes, renames or retypes, or edits an existing one, waits at every autonomy level. |
| `merge` | `human`, `agent` | `human` under `supervised`, else `agent` | Who merges once QA passes. `agent` merges only the head QA verified, with every check green. |
| `merge-method` | `merge`, `squash`, `rebase` | `merge` | How the factory merges; one the repo allows. |
| `budget` | tokens | 6000000 | Tokens per issue, its PR included, before it stops for a human. |
| `usage-reserve` | a share, `0.1` or `10%` | `10%` | The share of the subscription's limits left to the owner ([usage.md](usage.md)). |
| `usage-pace` | `week`, `off` | `week` | `week`: new work waits while the weekly limit is used faster than the week passes. `off`: the weekly limit holds only at the reserve, so the factory may spend the week at any pace, such as before a limit that resets early ([usage.md](usage.md)). |
| `parallel` | number | 3 | Sessions `/factory-dispatch` keeps working at once, and tasks one `/factory` batch runs at once. |
| `wip` | number | `parallel` | Issues in flight (started, not waiting on a human). `/factory-dispatch` starts new work only below it. Lower it to finish features one by one. |
| `build-parallel` | number | 2 | Of those, tasks that write code (`implement`, `update-branch`). |
| `serial` | task names | – | Tasks that run one at a time because they share one running app or set of ports (QA, the design scan, the usage scan). |
| `human-paths` | globs, a directory ending in `/` | – | Paths whose change waits for a human at the merge, at every autonomy level, beside the factory's own rules, which always wait (`docs/agents/factory.md`, `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `.mcp.json`). Keep it to files whose change reaches past the repo (CI workflows, infrastructure, database roles, registry config) or rewrites the agents' rules. A human's answer covers the files as they read them: a commit that changes one after the answer, other than a merge of the default branch, asks again, and so does a gate that names no head. |
| `human-edits` | globs, a directory ending in `/` | – | Paths where a change to an existing file (edit, removal, rename) waits for a human at the merge, while a new file merges like any other: guard tests and lint config, where a new test only makes the guard stricter. |
| `prod-urls` | URLs and hosts | – | Production, which no agent calls: `/factory-setup`'s guard hook blocks a command or fetch that names one. |
| `scan-every` | merges | 10 | Merges to the default branch between scans. `0` turns scans off. |
| `scans` | `architecture`, `design`, `retro`, `usage`, or `none` | `architecture, design, retro` | Scans that run every `scan-every` merges. `usage` runs only when listed: it needs the verify guide's `## Usage` or `personas.md` ([usage-scan.md](../tasks/usage-scan.md)). `/factory --scan <scan>` runs any of them on demand. |
| `preview` | `on`, `off` | `off` | `on`: when design goes forward, the owner (`po`) sees the sketch on a link and answers before anything is built; an answer that asks for a change sends it back to design. For `poc`, where a miss after implement, review and QA costs far more than a sketch. |
| `scenarios` | `<owner>/<repo>:<path>`, or a path | – | The owner's scenarios: short end-to-end stories, each a person, a moment and what they want («back after three weeks away, she knows within five seconds what to do today»). Kept outside what the builders read, ideally in another repo, as a holdout set: only QA and the usage scan see them ([brief.md](brief.md)). |
| `scenario-bar` | a share, `0.8` or `80%` | `0.8` | The share of scenario plays that must satisfy for QA to pass. |
| `design` | `prototype`, `design`, `off` | `prototype` | The designer's tool in an interactive run; `off` skips the design task. |
| `po`, `dev`, `fallback` | GitHub logins | – | Who a wait is for: `po` for product calls, `dev` for the rest, `fallback` when a role has nobody. |
| `start` | command | from the README | Starts the app for QA, the design scan and the usage scan's user tests. |
| `check` | command | what CI runs | The checks every code-writing task runs before it returns. |
| `regenerate` | command | – | Regenerates numbered files (migrations) after `update-branch` merges the default branch. |
| `deploy-check` | command | – | Proves the change runs as deployed (build the image, run the migrations on production-shaped data). QA runs it when the PR touches what it covers. |
| `schedule` | `hourly`, `none` | `none` | Whether a scheduled task runs `/factory-dispatch` every hour; always `none` with `tracker: local`. The [handoff](handoff.md) reads it. |
| `models` | `task=model` pairs, `*` for the rest; `haiku`, `sonnet`, `opus`, `fable` | – (the session's) | Each task's subagent model. Review's parts take `review-read` and `review-fix`. Name `*` whenever you name any, or unnamed tasks inherit the session's model. Cheaper models where the work is mechanical (`update-branch`, `qa`); the strongest where a mistake costs most (`spec`, `design`, `architecture`, `implement`, `review`, and `design-scan`, which sketches the fixes that start on their own). |
| `effort` | `task=effort` pairs, `*` for the rest; `low`, `medium`, `high`, `xhigh`, `max` | – (the session's) | Each task's reasoning effort: lower where the task follows a recipe (`update-branch`, `review-fix`), high where it judges. |
| `session-model` | a model ID | – (the dispatcher's) | The model of each session `/factory-dispatch` starts, the orchestrator. Its subagents take `models`. |
| `intake` | an Artifact URL | – | The intake page, where people outside GitHub send ideas and bugs and answer the factory's questions. Each request is filed and started at once, past `wip` and `parallel` (`factory-intake`). |
| `intake-max` | number | 5 | Intake requests started per day; the rest wait in the dispatcher's plan. |
| `panel` | an Artifact URL | – | Fabrikkpanelet, the owner's control panel: the queue, what waits, the sessions working, and commands (order, pause, start, answer, change, new task) the dispatcher applies through `conductor.py panel apply` (`factory-panel`). The order lives in the `agent:queue` issue's `agent:order` marker; `agent:paused` holds an issue and its PRs. |
| `release-workflow` | a workflow file in `.github/workflows/`, such as `deploy.yml` | – | The workflow a human runs to deploy production, and nothing else. The panel then shows «Venter på prod»: the PRs merged since its last successful deploy (see `release-step`), with a link to run it. No agent runs it. |
| `release-step` | a step name in that workflow, such as `Rull ut` | – | A run counts as a release only when this step succeeded, since a workflow can finish green having skipped its deploy. Unset, every successful run counts. Applies to `stage-workflow` too. |
| `stage-workflow` | a workflow file in `.github/workflows/` | – | With `release-workflow`: the stage deploy, so the panel also says whether the default branch's newest commit is on stage. |
| `main-workflows` | workflow files in `.github/workflows/`, or `none` | the `stage-workflow` | Workflows that run on pushes to the default branch and whose newest finished run there must be green before the factory merges, since a PR's checks never see them (a deploy that lost a permission, an infrastructure step nobody took). While one is red, every merge waits in `agent:merge` and one issue tells `dev` what failed; the next merge after it is green again closes that issue. A cancelled or skipped run counts for nothing. |
| `after-merge` | `glob=step` pairs separated by `;` | – | Steps only a human can take once a PR that changes these files has merged, such as `infra/=Run scripts/infra.sh nonprod`. A directory ending in `/` covers everything inside it. When the factory merges such a PR, it adds each step to the one «Steps only a human can take» issue. |
| `design-lint` | command | – | A deterministic design detector the review runs on the changed UI files before any design judgement, with the tool pinned in the repo. The review appends the files and leaves out findings the project waived with a reason. Report-only: it never blocks or holds a merge (`review-pr`, "Design lint"). |
| `web-guidance` | `<package>@<exact version>` | – | A web best-practice guide the frontend tasks consult, such as `modern-web-guidance@1.0.0` ([web-guidance.md](web-guidance.md)). |
| `trusted-bots` | logins | (none) | Bots whose `agent:*` labels the factory follows. Any other bot can start a spec with `agent:spec`; its other `agent:*` labels are ignored. |
| `factory-environment` | an environment ID (`env_...`) | – (the dispatcher's) | The cloud environment of each session `/factory-dispatch` starts. Set it when the dispatcher runs in its own environment (`/factory-dispatch`, **Install**). |

How QA starts and drives the app lives in `docs/agents/verify/`
(`factory-setup`'s `references/verify.md`).

## A local issue

With `tracker: local`, `conductor.py` keeps each issue in
`<tracker-dir>/<key>-<slug>/factory/`, beside whatever else the ticket's
folder holds:

- `issue.md`: `# <title>`, then the `Labels:`, `State:`, `Created:`,
  `Author:` and `Assignees:` lines, a blank line, and the body. A human
  starts the factory on an issue by adding `agent:spec` to `Labels:`.
- `comments.md`: the factory's comments, each between `<!-- comment ... -->`
  and `<!-- end -->`. A human answers a wait by typing below the last one;
  the next read stamps their text as a comment.
- `events.jsonl`: label events, for claims and stale locks.
- `pr-<n>/`: what the factory writes about the issue's PR `n`, kept off
  GitHub: `state.json` (labels, assignees), `comments.md` (answered the same
  way) and `events.jsonl`.
- `evidence/<task>-<time>/`, in the issue's or the PR's folder: a run's
  screenshots and recordings, linked by path from its comment.

The key is the ticket's id in lowercase (`seal-522`), or `local-<n>` for an
issue the factory files itself. The factory's PR names its issue with
`<!-- agent-issue: seal-522 -->` and no closing word; the conductor closes
the local issue once the PR merges.
