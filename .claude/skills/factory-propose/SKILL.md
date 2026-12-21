---
name: factory-propose
description: "Propose the factory's three best next steps from the vision, the backlog, the maps and the scans' proposals, as one questionnaire for the PO. Drafts `docs/product/vision.md` when it is missing."
disable-model-invocation: true
---

Each run starts the steps the PO accepted last time, then proposes the
**three best next steps** as one issue labelled `agent:proposal`. Run it in a
clone of the target repo, by hand or from a weekly scheduled task.

## Setup

- `$D` is `python3 <base directory>/../factory/scripts/conductor.py`, written
  in full in every command; from the repo root it is
  `python3 .claude/skills/factory/scripts/conductor.py` when the project
  carries the skills in `.claude/skills/`.
- GitHub is `gh api` REST only, and lists go through `$D list`: a cloud
  session blocks GraphQL (`gh issue`, `gh pr`, `gh search`) and
  `gh api --paginate` ([runtime.md](../factory-setup/references/runtime.md)).
  Pass every body as a file: `-F body=@<file>`.
- `<o>/<r>` is the last two parts of `git remote get-url origin`, without
  `.git`; the default branch is `gh api repos/<o>/<r> --jq .default_branch`;
  `<me>` is `gh api user --jq .login`.
- Read `AGENTS.md`, `CLAUDE.md`, `docs/agents/*.md` and the glossary; their
  rules bind you. Without `docs/agents/factory.md`, stop and point the human
  at `/factory-setup`.
- Under `tracker: local` (`$D config`), issues live in the clone's tracker
  folder: open one with `$D new <o>/<r> --title <title> --body-file <file> --me <me> [--label <label>]`,
  read one with `$D fetch`, and label one on the `Labels:` line of its
  `issue.md` (`factory`'s `references/config.md`, "A local issue").

## 1. Start what the PO chose

Find the last proposal:
`$D list 'repos/<o>/<r>/issues?labels=agent:proposal&state=all' | jq '[.[] | select(.pull_request == null and (.body // "" | contains("<!-- factory-propose -->")))] | max_by(.created_at) | .number'`,
then read it with `$D fetch <o>/<r> <number> --me <me>`.

- **Open**: the PO hasn't answered. Link it, report (step 6) and stop: one
  open proposal at a time.
- **Closed**: only answers whose `association` (as `$D fetch` prints it) is
  `OWNER`, `MEMBER` or `COLLABORATOR` count; without one, start nothing. For
  each step that person accepted ("yes" accepts the recommended ones),
  skipping an issue that already carries an `agent:*` label other than
  `agent:proposal`:
  - a backlog issue: `gh api -X POST repos/<o>/<r>/issues/<n>/labels -f 'labels[]=agent:spec'`;
  - otherwise a new issue with the step as body:
    `gh api -X POST repos/<o>/<r>/issues -f title=<title> -F body=@<file> -f 'labels[]=agent:spec' --jq .number`.
- **None**: go on.

Done when every accepted step has an issue labelled `agent:spec`.

## 2. Make sure there is a vision

The vision is `docs/product/vision.md`, owned by the PO. When it exists, read
it and go to step 3. When it is missing, draft it from the README, the open
`wayfinder:map` issues (destination and decisions so far) and the glossary:

```markdown
# Vision

**For whom:** <the users, in the glossary's words>

**The problem:** <what they can't do today, and what it costs them>

**The goal:** <what is true for them when the product works, in 1–3 lines>

**Not now:** <what the product deliberately leaves out>

**Next horizon:** <the next one or two big moves, from the maps>
```

Write only what the sources say, and mark every inference "(draft:
assumed)". Open a PR labelled `agent` that adds the file
(`gh api -X POST repos/<o>/<r>/pulls -f head=<branch> -f base=<default> -f title=<title> -F body=@<file>`),
and propose from the draft; the proposal says the vision is a draft and links
the PR.

## 3. Gather the candidates

- **Backlog**: open issues without an `agent:*` label, with labels, age and
  reactions, from `$D list 'repos/<o>/<r>/issues?state=open'`, dropping
  entries with `.pull_request`.
- **Maps**: each open `wayfinder:map`'s frontier: open, unblocked, unclaimed
  children.
- **Scans**: open `agent:proposal` issues whose body ends with
  `<!-- agent:proposal-from <scan> -->`, and the scans' latest reports on the
  log issue (`agent:log`).

Done when each candidate has a one-line summary and its source.

## 4. Pick the top three

Rank by how far a step moves the product toward the vision's goal, against
its size. A step that unblocks others, or a finding that gets costlier as it
waits, ranks up. One feature at a time: a step that would run beside a
feature already in the factory ranks last.

Done when you hold three steps, each with what it is, why now, its size
(S/M/L) and its source.

## 5. Ask the PO

The PO is `po` in `$D config`, else `fallback`. Open one issue titled "Next
steps (factory-propose)", labelled `agent:proposal`, assigned to the PO, with
`<!-- factory-propose -->` as the body's last line. The body:

- **Context**: the vision's goal, and the draft PR when there is one.
- **How to answer**: answer under each question and close the issue; "yes"
  accepts the recommendation.
- One heading per step, "Should the factory take <step>?", with the
  recommendation ("Yes" for the steps you'd take first), its reason, size and
  source.

Then get the answers:

- **The PO is in this session** (interactive, and the human is or speaks for
  the PO): ask the three questions with AskUserQuestion when available,
  recommendation first. Post the answers as one comment opening "Answered in
  a Claude session by <login>", close the proposal, and run step 1 on it now.
- **Otherwise** the PO answers on GitHub, and the next run starts what they
  accepted.

Done when the proposal is answered and its steps started, or it is assigned
and waits for the PO.

## 6. Report

In the human's language: the proposal's link, the three steps, and each
started step's issue. End with the **handoff** from `/factory`'s
[references/handoff.md](../factory/references/handoff.md), with `schedule`
from `$D config`:

- Steps started: **Automatic**: `/factory` takes each `agent:spec` issue.
  **You**: "nothing" under `schedule: hourly`, else "type `/factory`".
  **After that**: the factory writes each spec, builds it, and stops for a
  human only where `autonomy` says.
- Proposal waiting: **Automatic**: nothing. **You**: answer under each
  question and close the proposal, then type `/factory-propose`. **After
  that**: that run opens an `agent:spec` issue per accepted step, which
  `/factory` then specs and builds.
