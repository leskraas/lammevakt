# The factory

Settings for `bredvid-factory` in this repo. `agent:<task>` labels on issues
and PRs ask for work, and `/bredvid-factory:factory` runs it;
`/bredvid-factory:factory-setup leskraas/lammevakt` checks the setup. The
`factory` block at the bottom is the project's settings; the keys are in the
plugin's `factory` skill, `references/config.md`.

## When it runs

The owner opened for hourly runs on 2026-12-22 (`schedule: hourly`), before
any issue had gone through the factory by hand.

- One scheduled task, "Factory lammevakt", wakes one kept session, "Factory
  lammevakt (dispatch)", every hour with `/bredvid-factory:factory-dispatch`.
  It is created only after the owner says yes to turning it on; until then
  the factory runs only when the owner types `/bredvid-factory:factory <issue>`.
- The runs may push the factory's branches, open and label PRs, and comment.
  They never merge (`merge: human`).
- They run on the private jbg5762 Claude account, which other factories
  share. `usage-reserve` is the share of its limits kept for the owner.
- No agent creates any other schedule, trigger, routine or loop, even when a
  task, a retro or a scan proposes one. Propose it in an issue instead.
- To stop it, the owner pauses the scheduled task and sets `schedule: none`.

## Full speed until 28 December 2026

On 2026-12-22 the owner asked for full speed until the account's week resets
(Monday 28 December, about 11:00 Oslo). Until then `usage-pace: off` and
`usage-reserve: 2%`. After the reset they go back to `usage-pace: week` and
`usage-reserve: 30%`, and this section is deleted.

The same day the owner raised the live bounds to six tasks at once, three of
them writing code («Ja»). The live settings use them until the reset; the
standing values below stay at two.

## Skills

`skills: plugin`: the factory and the skills its tasks read come from the
`bredvid-factory` plugin and the plugins it depends on, which the account
loads. The repo carries no copies: a copy in `.claude/skills/` would take the
bare name `/factory` before the plugin. When the guard check in
`factory-setup` turns red, copy its `scripts/guard.py` to
`.claude/hooks/factory-guard.py` unchanged.

## This project's choices

- **Phase `poc`: quick and bold.** Each POC proves its idea end to end at the
  first farm, as the quickest thing that shows it working. Shortcuts are
  `Debt:` lines, the first work when a POC moves to a durable stack.
- **Supervised, merged by a human.** `autonomy: supervised`, `merge: human`:
  the spec, every one-way door and every merge wait for the owner.
- **Two POCs at a time, for now.** `wip: 2`, `parallel: 2`,
  `build-parallel: 2`: `fjosopptakeren` (#1) and `fodselsuret` (#4), which
  share no code or data. Every other POC waits for a verdict (ADR 0001).
- **4 million tokens per issue** (`budget: 4000000`; the owner, 2026-12-25,
  asked whether Lammevakt may use 4 million instead of 3: «ja»).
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
  `/bredvid-factory:factory --scan <scan>`.
- **GitHub Actions minutes are scarce** (a private repo on the free plan).
  The factory's `check` runs in its own session, and Vercel builds `main`
  outside Actions, so CI stays minimal: at most one workflow, on
  `pull_request` only, with a `paths` filter, `concurrency` with
  `cancel-in-progress`, a short `timeout-minutes`, and no e2e or browser
  jobs. No workflow exists yet. `/bredvid-factory:factory-setup` will show "CI runs the
  tests" red; that is accepted.
- **`check`** runs `scripts/check-pocs.sh` (every folder under `pocs/` with a
  `package.json`; pass a folder name to check one). `start` is set when the
  first POC exists.
- **Hosting**: ADR 0002 (Vercel Hobby and Neon free tier for the app, our own
  FTP receiver on a free VM). `prod-urls` is filled in when the first POC has
  a production URL. A PR gets no Vercel preview: Hobby allows 100 deployments
  a day for all the owner's projects together, and past that production stops
  deploying too. So the PR that creates a POC adds `pocs/<name>/vercel.json`
  with `"git": { "deploymentEnabled": { "claude/**": false, "agent/**": false } }`;
  `main` still deploys. A PR that must be seen on Vercel adds its own branch
  there as `true` and takes the line out again before it merges. Sketches are
  Claude artifacts and screenshots, so `preview: on` is not affected.

**The panel.** `panel` is Fabrikkpanelet, private to the owner: the queue,
what waits, and commands the dispatcher applies on its next run. Whoever may
edit the page can run the factory and answer as the owner. The page's switch
and «Kjør nå» act only on the scheduled task named exactly "Factory
lammevakt", because the account runs other factories too: keep that name, and
keep that filter (`pickTrigger`) when the page is updated from the plugin.

**Live settings.** `live-settings` lets the owner change pace and capacity
without a merge, inside those bounds, with `conductor.py live-settings`
(the plugin's `config.md`, "When a change takes effect"). Use it only when
the owner asks, with `--until` for a temporary change. Changing the bounds
takes a merge.

```factory
tracker: github
autonomy: supervised
phase: poc
merge: human
merge-method: squash
budget: 4000000
usage-reserve: 2%
usage-pace: off
wip: 2
parallel: 2
build-parallel: 2
live-settings: parallel=1..6, wip=1..6, build-parallel=1..3, usage-reserve=2%..50%, usage-pace=week|off
schedule: hourly
scan-every: 0
preview: on
panel: https://claude.ai/artifact/64B81kjR1PmYYPwRR1acit
design: prototype
skills: plugin
factory-environment: env_01M3ot71TcXV8wWjJL3dQcqH
po: leskraas
dev: leskraas
fallback: leskraas
check: scripts/check-pocs.sh
human-paths: .github/, .claude/, AGENTS.md, CLAUDE.md, GOAL.md, docs/agents/factory.md
models: update-branch=sonnet, qa=sonnet, *=opus
effort: update-branch=medium, qa=medium, implement=medium, *=high
```
