---
name: review-pr
description: "Review a repo's new and updated pull requests unattended: fix, push, comment. Takes `<owner>/<repo>`, or `<owner>/<repo>#<n>` for one PR, drafts included. The shared routine starts it as `/review-pr <owner>/<repo>#<n>` when someone adds the label `review` to a PR."
disable-model-invocation: true
---

Review new and updated pull requests in one repository: find problems, fix what a person doesn't have to decide, push, and leave the rest on its lines for the owner. The argument names the repository (`<owner>/<repo>`); `<owner>/<repo>#<n>` narrows the run to PR `n`. You run unattended, so settle every choice yourself. Review every PR however big it is. Use subagents so the main thread keeps its context.

**The review is cold.** It reads three sources: the diff, the repo's standards, and the issue the PR closes as the spec. The PR body and the author's comments stay out of it, because a reviewer who shares the builder's argument is argued into the builder's shortcut. Only a PR that links no issue is reviewed against its own body.

## Setup

Given `<owner>/<repo>#<n>` for a PR that carries the label `review`, claim it first (step 0.5) with `gh api`, before you clone anything, so a run that lost the claim stops at once.

1. Attach and clone the repository, check out the latest default branch, and run `git remote set-head origin -a`.
2. Read `CLAUDE.md`, `AGENTS.md`, `docs/agents/*.md` and, if present, `docs/agents/review.md` and the repo's coding standards (`CODING_STANDARDS.md` or what the docs name). Their rules bind every step below, and `docs/agents/review.md` overrides this skill where they conflict.
3. Work out the **checks** from the repo itself: the package manager from the lockfile (`pnpm-lock.yaml` → pnpm, `package-lock.json` → npm, `yarn.lock` → yarn, `bun.lock` → bun), and the scripts in `package.json` for formatting check, lint, typecheck, build and unit tests. Prefer what CI runs (`.github/workflows/`) when it differs, and the `check` setting in `docs/agents/factory.md` when there is one. Note its `design-lint` setting too, if any: the design lint in step 1 runs it. Run only scripts that exist; a format script that writes files counts as a check only in its check mode (`prettier --check .`).
4. Keep to read-and-build commands. Skip anything that migrates, seeds, pushes a schema, deploys or reaches a real database or service, whatever the repo docs call it.

**Asking for a review.** Anyone with write access asks for a review by adding the label `review` to a PR. One shared routine, with a GitHub trigger per repository on `pull_request.labeled` filtered to that label, starts `/review-pr <owner>/<repo>#<n>`. Adding the label again asks for a review of the new head.

Every GitHub call is `gh api` on the REST API: a cloud session blocks GraphQL. A review marker counts only when its comment's author has write access (`author_association` `OWNER`, `MEMBER` or `COLLABORATOR`), because anyone can type one.

## 0. Pick the PRs

1. List open PRs. Skip drafts, PRs whose head branch lives in a fork, PRs labelled `agent` (the factory reviews its own PRs in its `review` task), and PRs labelled `agent:in-progress` (a run is on them). Given a PR number, take that PR whatever its labels, draft or not.
2. For each remaining PR, find its latest review: a comment with `<!-- bredvid-review head=<sha>` (or an older bare `<!-- bredvid-review -->`).
   - **New**: none. Review the whole PR.
   - **Updated**: the head has commits after the head that review names (after the comment, for one that names none), other than its own fix commits and plain merges of the base. Review only that range, and say so in the heading.
   - Otherwise skip it.
3. With nothing to review, end without posting anything. Given a PR number, say so and link its latest review.
4. Take the PRs oldest first, and finish one (pushed and commented) before you start the next.
5. **Claim each PR first**, since several runs can fire on one event. A PR that carries the label `review` is claimed by removing that label: `gh api -X DELETE repos/<o>/<r>/issues/<n>/labels/review`. A 404 means another run took it: move on and post nothing. On 200, add `agent:in-progress` and go on. Otherwise add the label: `gh api -X POST repos/<o>/<r>/issues/<n>/labels -f 'labels[]=agent:review'`, then take it: `gh api -X DELETE repos/<o>/<r>/issues/<n>/labels/agent:review`. GitHub answers the first `DELETE` with 200 and every later one with 404, so a 404 means another run has the PR: move on, and post nothing. On 200, add `agent:in-progress`. Remove `agent:in-progress` when you are done with the PR, whatever happened. Create a missing label first with `gh api -X POST repos/<o>/<r>/labels -f name=<name>`; a 422 means it exists.
6. Diff against the PR's own base branch, which may be another PR's branch (`git diff origin/<base>...HEAD`). After every checkout, install dependencies with the lockfile frozen (`pnpm install --frozen-lockfile`, `npm ci`, …), because they differ between branches.

## 1. Collect findings

Find the **spec**: the issue the PR body closes (`Closes #<n>`), with its acceptance criteria and any `## Decisions`, plus the ADRs it cites. Without a linked issue, the PR body is the spec.

Run the reviews as parallel subagents, report only: none of them edits files. Each subagent loads its skills with the Skill tool. A skill that isn't available there is skipped and named under **Skills** with the reason.

The skills below come from the `bredvid-engineering` and `bredvid-design-engineering` plugins (`bredvid-engineering:codebase-design`) or, in a routine run, from a `.claude/skills/` checkout, without the prefix. `code-review` means Bredvid's two-axis skill: `bredvid-engineering:code-review` from the plugin, `bredvid-code-review` from a checkout, never the built-in `/code-review`. Give each one the PR number, the diff command, the spec, `rules.md` (below) and a report file under a scratch directory, and ask it to verify each finding against the code and give file:line, severity, a concrete failing scenario and a proposed fix.

**Rules digest.** Before starting the reviewers, write `rules.md` in the scratch directory once: the rules from Setup that bear on the files in the diff, and the ADRs the spec cites, each quoted with its path and heading. Leave out rules about areas the diff does not touch. Reviewers work from `rules.md` and open a source only to check a rule they are about to cite, so no reviewer rereads every doc.

1. **Standards**: `code-review`, Standards axis, and `codebase-design` (are the modules in the diff deep, do the seams sit in the right place). Include the repo's own convention skills that match the diff (for example a `react-patterns` or `typescript-patterns` skill in `.claude/skills/`).
2. **Spec**: `code-review`, Spec axis, against the spec.
3. **Security**: follow [security.md](security.md) over the diff command. It replaces the built-in `security-review`, which cannot take a range.
4. **UI**, only when the diff touches `.tsx`, `.jsx`, `.css` or `design/**`, even when the change looks like logic only:
   - **Design lint** first, when the repo sets `design-lint`: see below. The UI reviewers get its report.
   - `emil-design-eng`.
   - `break-ui` in report-only mode: list what worst-case data breaks, without rendering the toggle.
   - `mobile-native`.
   - `animation-performance` when the diff contains motion (transition, animation, keyframes, spring).
   - `apple-design` for gestures, drag, sheets or springs.

**Design lint.** A deterministic step that runs before any design judgement, in the main thread or one subagent. It needs the UI condition above and a `design-lint` command in the repo's `factory` block (`docs/agents/factory.md`), such as `design-lint: pnpm exec impeccable detect --json` (Impeccable's detector, pinned in the repo: exit 0 is clean, 2 is findings, 1 is a target it could not scan). Without the key, skip it and say nothing.

1. Run the command from the repo root with the diff's changed UI files that still exist appended as arguments, and save its output. Done when it has run once over those files.
2. Write `design-lint.md` in the scratch directory: per finding, the rule, `file:line` and the tool's message. Leave out a finding the project has waived with a reason, in the tool's ignore config or an inline comment. A waiver the diff adds without a reason is itself a finding: name the rule and its line. Done when every finding is listed or left out for a waiver with a reason.
3. If the command is missing, fails to start, or reports a file it could not scan, put that in one line under **Checks** and carry on.

The lint is report-only: its findings inform the reviewers and never block a PR or hold a merge by themselves. A UI reviewer verifies each one against the code, and a finding it judges a real defect it reports as its own, with the rule's id, under the usual severity rules. The rest are listed under **Design lint** in the comment.

For a diff over about 3,000 lines that isn't generated, split the Standards and Spec axes over more subagents, by area. If the Agent tool is unavailable, run the same reviews one after another yourself and write each report before starting the next.

Merge the reports into one list, each finding tagged with the skill or skills that found it, duplicates merged. Done when every review has its report, or a line under **Skills** saying why it was skipped.

## 2. Fix

Verify every finding yourself before acting on it. Sort each into one of two piles:

- **Fix** everything a person does not have to decide, however large: a real defect, a missing test, a deeper module, a duplicated rule. Where behaviour changes, write a failing test first. Larger fixes can go to a subagent with the verified list.
- **Leave** what needs a decision: product behaviour the spec leaves open, a trade-off between two documented rules, a change beyond the PR's purpose, or a guard file the repo docs name. Record why.

**Needs the owner** holds only two kinds: product behaviour the spec leaves open, and a conflict between two documented rules. Anything the repo's docs, ADRs or the spec settle is yours to settle: fix it, or leave it with the rule that settles it. An owner point an earlier review raised and nobody answered is one line linking that review.

Review a PR that conflicts with its base as it stands, and say so under **Checks**: reconciling it is the author's work (or the factory's `update-branch`), so the base stays out of your commits.

Then run the checks from Setup that are cheap and local: format check, lint, typecheck, and the unit tests the PR or your fixes touch. Build, the full suite and end-to-end runs are CI's: it runs them on the head you push, and the merge waits for them. Read the PR's check runs for the head you reviewed and list them under **Checks**; a red CI job your fix concerns is run locally before you push. Done when the local checks pass. A fix that keeps a check red moves to Leave, reverted, with the error as its reason. A check that is red on the base branch too is pre-existing: record it under **Checks** and carry on.

Commit each fix on the PR branch, with a message naming the finding. Done when every finding is fixed, or left with its reason.

**Before you push, read the PR again** (`gh api repos/<o>/<r>/pulls/<n>`):

- Still open, and its head is the commit you started from: push as a normal push. History on the PR branch stays as it is: no rebase, no force-push.
- Merged or closed, or its head moved: your fixes must not be lost, and must not land on code nobody reviewed. Push them to a new branch, `<pr branch>-review-<short head>`, and open a PR from it: into the PR's branch when it is still open, into its base when it merged. Link it in your comment.

## 3. Comment

Post one comment, and one review with the findings you left on their lines.

1. **Inline**: post the findings left as one review, `event` `COMMENT`, each on the first line of the diff it concerns (`gh api -X POST repos/<o>/<r>/pulls/<n>/reviews --input <file>` with `commit_id`, `body` and `comments: [{path, line, side: "RIGHT", body}]`). Each says what decision it needs.
2. **The verdict comment** starts with `<!-- bredvid-review head=<head after your fixes> by=routine -->`, then a heading naming the reviewed head and, for an updated PR, the range reviewed. Then:

   ```markdown
   ## Standards: PASS | CHANGES REQUESTED
   One line of reasoning, then each fix, worst first: its commit, the rule it answers.

   ## Spec: PASS | CHANGES REQUESTED
   One line of reasoning, then each fix.

   ## Needs the owner
   Decisions only the owner can make. Omit when there are none.

   ## Left
   Each finding left, its severity and the skill that found it, one line each,
   security first. Medium and low ones go inside a <details> block.

   ## Rules this review wanted and could not find
   Anything you wanted to fail the change for that no standard covers.

   ## Design lint
   Report only. The lint findings no review took up, one line each, inside
   a <details> block. Omit when design-lint did not run.

   ## Checks
   Each command and its result.

   ## Skills
   Which ran, which were skipped and why, and whether they ran as subagents.
   ```

Keep the part outside `<details>` under about 1,500 characters: outside it go the two verdicts, at most five fixes (worst first), the owner points, and findings left at high or critical. Everything else (more fixes, medium and low findings, the full **Checks** and **Skills**) goes inside `<details>` blocks. A finding or owner point an earlier review of this PR already raised, and that still holds, is one line linking that review rather than repeated in full.

Post the comment even when nothing was fixed, then remove `agent:in-progress`.
