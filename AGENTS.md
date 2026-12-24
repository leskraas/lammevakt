# lammevakt

An app that alerts a sheep farmer when a ewe is lambing, from the camera they
already have (working name). Read `GOAL.md` first. Screens are Norwegian;
everything else (code, docs, issues, PRs, commits) is English.

## Layout

- `pocs/<name>/`: one POC per idea (ADR 0001). `pocs/README.md` lists them.
- `docs/design/`: the design system. Every task that draws or builds a screen
  reads its `README.md` first.
- `docs/agents/`: how agents work here, including the factory
  (`docs/agents/factory.md`).
- `GLOSSARY.md` and `docs/adr/`: the glossary is created lazily (see
  `docs/agents/domain.md`).

## Background

The analysis lives in the owner's wiki (`leskraas/personal-wiki`,
`docs/ideer/lammevakt/`): lambing signs and detection, camera integration,
market, Foscam remote access and cloud APIs. Every spec reads its README.

- Read `../personal-wiki/docs/ideer/lammevakt/` when that clone exists, else
  `gh api repos/leskraas/personal-wiki/contents/docs/ideer/lammevakt/<file> -H "Accept: application/vnd.github.raw"`.
- New research goes into the wiki, never into this repo.
- Design work reads the wiki's `docs/design-research/designer.md` the same way.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `leskraas/lammevakt`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Rules for agents

- All work in `pocs/` goes through the `bredvid-factory` plugin (`/bredvid-factory:factory`, and the tasks it runs: spec, design, implement, review, QA), not by hand outside it. The owner starts each run, or the one scheduled task the owner approved.
- Guard files are `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md` and `docs/agents/factory.md`. Never weaken one to get green, and name every change to one in the PR.
- Never read `.env*`, never use a production URL or key locally.
- Never use `--no-verify` and never force push.
- Never run `npx`, `npm exec`, `pnpm dlx` or `bunx` without an exact version.
  New dependencies get an exact version.
- The guard hook in `.claude/hooks/factory-guard.py` enforces these; never
  weaken it to get green.
- GitHub Actions minutes are scarce: run checks locally, and never add a scheduled, matrix or e2e workflow (see `docs/agents/factory.md`).
- The factory's only schedule is the one hourly task the owner approves, as
  `docs/agents/factory.md` says: do not create any other schedule, trigger,
  routine or dispatch loop.
- Camera credentials and FTP passwords are secrets: never in code, issues,
  logs or screenshots. Pictures from the barn are personal data when people
  are in them; keep them out of the repo.
