# Update branch

Brings a PR up to date with the default branch: merges it in, reconciles the
conflicts, and renumbers what parallel work numbered twice. This is
**reconciliation**: every line you write keeps what one side or both already
meant.

It starts when:
- a PR waiting for QA or merge is behind and `conductor.py update` couldn't
  bring it up to date (a conflict, or a numbered file both sides added);
- only merges of the default branch (such as GitHub's «Update branch» button)
  moved the head after QA: the merge is already there, and your job is to
  confirm it needed no judgement so QA carries forward;
- a human set `agent:update-branch`.

1. **Merge.** Make your worktree on the PR's branch, then
   `git fetch origin <default>` and `git merge --no-edit origin/<default>`.
   On "Already up to date", check each merge commit on the first-parent chain
   since the head QA verified: `git merge-tree --write-tree <sha>^1 <sha>^2`
   must succeed without conflicts and print the same tree as
   `git rev-parse <sha>^{tree}` (an empty `git show --cc` hides a conflict
   resolved by taking one side whole). Any merge that fails is not clean:
   return `next` `review`. Either way, go on to step 3.
2. **Reconcile each conflict**, keeping what both sides meant: the default
   branch's changes and the PR's. Where both added entries to one list (an ADR
   index, the glossary, a changelog, imports), keep both, each in its sorted
   place. When both can't hold (one side deleted what the other changed, two
   rules contradict), return `blocked` with the conflict and your
   recommendation. Done when no conflict marker is left.
3. **Renumber.** A numbered file the default branch now also has (an ADR, a
   migration, a decision ID) moves to the next free number, with every
   reference to it. Then run `regenerate` when set, so generated files such as
   migrations are rebuilt on top of the default branch's.
4. **Check the verify docs.** For each file under `docs/agents/verify/` the
   merge brought in from the default branch
   (`git diff --name-only <base> HEAD -- docs/agents/verify/`, `<base>` the
   head before your merge, or the head QA verified on "Already up to date"),
   `git grep` the labels, controls and selectors it names in the merged
   tree. Text that names UI the PR deleted or changed is stale: bring it in
   line with the PR and return `next` `review`. Done when no verify file
   names UI the branch no longer has.
5. **Prove it.** Run `check`. A failure the merge caused is yours to fix.
   For one you think the default branch already has, run it on
   `origin/<default>`: when it fails there too, it goes in `found_on_main`
   (`brief.md`, "The result"); when it doesn't, the merge caused it. Done
   when the checks pass, or every failure left is in `found_on_main`, and
   the working tree is clean.

## Result

- **outcome**: `forward`, or `blocked`.
- **clean**: true when the merge had no conflict, or conflicts only in
  numbered files, lockfiles, import lists, and an ADR index or changelog
  where you kept both sides' entries word for word (step 2), `regenerate`
  changed nothing else, and step 4 changed no verify file. A conflict in
  the glossary or any other text is not clean.
- **next**: leave it out when `clean`, and the run goes on to the task it
  interrupted (QA or merge). `review` when you reconciled code by judgement
  or brought a verify file in line, so someone reads what you chose.
- **branch**, **head**: the PR's branch and the merge commit.
- **pr_body**: the whole PR body, when what you reconciled leaves it wrong.
- **found_on_main**: each failure step 5 reproduced on the default branch.
- **comment**: what came in from the default branch, each conflict and how
  you reconciled it, each renumbering, and the checks.
