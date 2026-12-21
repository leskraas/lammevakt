# Implement

Builds the issue on its branch, or does what sent its PR back. The first run
returns the branch and the PR to open; later runs add commits to the same
branch.

1. **Read why you are here.** The issue: its acceptance criteria and its
   `Design`, `Architecture` and `Decisions` sections. Then the item you were
   started on:
   - **The issue** (first run): build the whole issue, on `agent/<n>-...` when
     architecture already committed to it.
   - **The PR** (later run): everything since your last run, at its cause: the
     latest review's findings (run comment and inline comments), the criteria
     QA failed, the check that failed at merge, the changes a human asked for
     since the last wait, or what a spec, design or architecture run changed in
     the issue (build the difference). Fix each at its cause, not its symptom.
     When a human's comment at the merge wait asks for no change, return
     `blocked` with the question "Merge the PR, or say what to change?" and
     build nothing.

   Done when you can list every reason you are here.
2. **Build.** Read and follow `bredvid-engineering:implement`'s `SKILL.md`, or
   `bredvid-engineering:implement-spec`'s when the issue has sub-issues (the
   `bredvid-engineering` plugin, or `.claude/skills/<name>/` in the repo; both
   are user-invoked only). You have no Agent tool: do the work a skill gives
   subagents yourself, one after another, all of it. Build to the phase's
   **bar** (`questions.md`, "The bar") and make the restructuring the
   `Architecture` section names. HTML, CSS or client-side JavaScript with
   `web-guidance` set: follow [web-guidance.md](../references/web-guidance.md)
   first.

   **The sketch owns the look and behaviour, architecture owns the
   structure, and where they conflict architecture settles it in the
   issue.** Build to every match point in the `Design` section, exactly,
   from the sketch's images and the match points, never from a sketch's
   code. Deviate only where `Architecture` lists the deviation, or for a
   structural reason it missed, returned as a decision with the match point
   and the reason. Every deviation goes in the PR body under **Deviations
   from the sketch**: the match point, the reason, and what the user sees
   instead, with its screenshot as an `evidence:` link in your comment. Done when every acceptance criterion and match
   point, or every reason from step 1, has a commit and the test the bar
   asks for.
3. **Prove it.**
   - Run the project's `check` (or what CI runs) with every test the change
     touches, and `deploy-check` when set and the change touches what it
     covers (migrations, the image, startup scripts). A failure that also
     fails on `origin/<default>` is not this issue's: it goes in
     `found_on_main`.
   - **Show each test red.** For each acceptance criterion (under `poc`, the
     happy path), break the code that delivers it once (drop the parameter,
     switch off the effect, empty the input a check reads) and run the test
     that claims it. It must fail; when it stays green, make it measure what
     the criterion names and try again. Then restore the code. Put each red
     run's output in the evidence folder as `<k>-red.txt` and link it in
     your comment, one line per criterion. Under `maintain`, the failing
     test you wrote first is that red run.
   - Each user-facing feature the PR adds or changes has its file in
     `docs/agents/verify/features/` (`factory-setup`'s
     `references/verify.md`). For each label, control, keyboard shortcut or
     rule the diff removes, renames or changes, `git grep` it in
     `docs/agents/verify/` and bring every hit in line in the same commit,
     a guide's runnable script too. QA drives the criteria from these
     files, so stale text fails a criterion that holds. Name those files in
     your comment.
   - A change that shows in the UI gets a before and an after screenshot in
     the evidence folder, in the sketch's screens, states and widths when
     the issue has one.

   Done when every check passes, or fails on the default branch too and is
   in `found_on_main`, every criterion's test has been red with its code
   broken and is green with it restored, no file under `docs/agents/verify/` names what the
   diff took away, and the working tree is clean.
4. **Describe it.** First run: a PR title and body in the voice of
   `bredvid-engineering:pr`: what the issue asked for, what you built, what you
   left out on purpose, the deviations from the sketch, the evidence, the web
   guides that shaped it, and a **Decisions** line linking the issue's
   section. Later runs: your comment.

## Result

- **outcome**: `forward` (next `review`); `back` with `next` `spec`, `design`
  or `architecture` when a human's answer overturns what that task decided,
  saying what it must redo; or `blocked`.
- **branch**, **head**: the branch and its last commit.
- **pr_title**, **pr_body**: on the first run. Later, **pr_body** when your
  work leaves the PR body wrong: the whole body, as it should read now.
- **decisions**: any you made while building; a one-way door here waits like
  any other. A decision that narrows a criterion, moves part of it to another
  issue, or accepts behaviour that contradicts it puts the criterion's number
  in `criterion` and the proposed text in `answer`.
- **evidence**: the evidence folder, when you put screenshots there.
- **found_on_main**: each failure outside this issue that you also showed
  on `origin/<default>` (`brief.md`, "The result").
- **comment**: what this run built or fixed, each reason from step 1 with the
  commit that answers it, and the checks with their results.
