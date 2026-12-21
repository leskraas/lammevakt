# QA

Checks every acceptance criterion against the running app, on a head that
contains the default branch, and publishes the evidence. The verdict covers
that head only: the factory merges only the commit QA verified.

Read-only on the repo: your writes are evidence.

1. **Check out the head.** Fetch the PR, make your worktree on its branch, and
   note `git rev-parse HEAD`.
2. **Number the acceptance criteria** in the issue body in order, from 1.
3. **Start the app** and drive it as `docs/agents/verify/README.md` says, with
   the feature file in `docs/agents/verify/features/` for each feature a
   criterion touches. Without a guide, use the `start` setting or the README,
   and say in your comment that the repo has none (`/factory-setup`). Done when
   the app answers.
4. **Check each criterion** as a user would: run the repo's end-to-end flows
   that cover it, then drive the real user path. Capture the action, the state
   after it, and the side effects (rows written, requests sent, messages
   delivered). Each criterion gets a screenshot `<k>-<what>.png` in the
   evidence folder, or, when nothing on screen shows it, the command and its
   output. Only evidence passes a criterion; green CI is not evidence. A
   drive log or a probe's output keeps a token's shape and never its value
   (`workspace.md`, "Evidence"). Done when every criterion has a verdict and
   its evidence.
5. **Fidelity**, when the issue's `Design` section has match points: run
   [design-critic.md](design-critic.md), "Confirm a build". Done when every
   match point and every sketch image has its verdict.
6. **Measure the budgets** in the guide's `## Budgets`, each with its command,
   on the flows the PR touches and the main flow (`references/qualities.md`,
   "Budgets"), and each **Quality:** criterion the same way: the number, not
   the impression. Without `## Budgets`, say so in your comment
   (`/factory-setup`). Done when every budget has its number against its
   limit.
7. **Scenarios**, when the settings carry `scenarios`: read the file it
   names (a `<owner>/<repo>:<path>` through `gh api .../contents/<path>`,
   else the path), take every scenario whose person or moment the PR's
   change touches, and play each through the running app three times as
   that person, fresh each time. A play **satisfies** when the person would
   reach what the scenario says they want without help, in the time it
   allows. Never copy a scenario's text into your comment or the PR: name
   it, and say what the person met instead, so implement fixes the app and
   not the test. Done when every touched scenario has its plays.
8. **Check it runs as deployed.** When `deploy-check` is set and the PR
   touches what it covers, run it; a failure fails the PR, its output the
   evidence.
9. **Check the head again**: `gh api repos/<o>/<r>/pulls/<pr> --jq .head.sha`.
   A moved head holds commits nobody reviewed or verified.

## Result

- **outcome**:
  - `forward`: every criterion, match point and budget passes on an unmoved
    head;
  - `back`, `next` `implement`: a criterion, a match point (`differs`), a
    budget or the deploy check fails, or the scenarios' satisfaction (plays
    satisfied over plays) falls below `scenario-bar` (default 0.8);
  - `back`, `next` `review`: the head moved;
  - `blocked`: the app can't run here.
- **head**: the commit you verified.
- **failed**: the numbers of the criteria that failed.
- **scenarios**: `[{name, plays, satisfied}]` from step 7.
- **evidence**: the evidence folder.
- **found_on_main**: a failure outside this PR's criteria (a red e2e flow, a
  bug on a path the PR doesn't touch) that you also showed on
  `origin/<default>` (`brief.md`, "The result").
- **comment**: the line "Verified at `<head>`. A push after this needs QA
  again.", then a table of criteria (number, criterion, verdict, `evidence:`
  link), a table of match points (point, verdict, the sketch and build
  images as `evidence:` links), a table of budgets (budget, limit, measured,
  verdict), and for each failure what you saw against what was asked. Name any criterion you drove
  without a feature file.
