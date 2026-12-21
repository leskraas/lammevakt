# Worktree, numbered files and evidence

Several runs share one clone; these rules keep each run in its own lane.

## Your worktree

Work only in the worktree the brief names; the orchestrator's clone stays on
its default branch.

- **New branch** (architecture or implement, issue with no branch yet):
  `git fetch origin <default>`, then
  `git worktree add -b agent/<n>-<slug> <worktree> origin/<default>`, `<slug>`
  three or four words of the issue title in kebab case.
- **Existing branch** (`agent/<n>-...` on origin, or the PR's branch):
  `git fetch origin <branch>`, then
  `git worktree add -B <branch> <worktree> origin/<branch>`.

Install dependencies with the lockfile frozen, as the README or CI does.
Commit with `git commit` and let every hook run; when a hook rejects a
commit, fix the work and commit again. History is append-only: new commits
and merge commits only. Return the branch as `branch`; `apply` pushes it.

## Shared files

Parallel runs edit the same files, and every line two branches both touch
conflicts again each time one of them merges. Keep your lines apart:

- **Numbered files** (ADRs `docs/adr/0012-...`, migrations, decision IDs):
  write a new ADR as its own file, numbered one above the highest on
  `origin/<default>`, never as an addendum to an existing ADR. Generate a
  migration with the project's own command. Parallel runs taking the same
  number is expected: `update-branch` renumbers the newer file and runs
  `regenerate`.
- **Lists** (an ADR index, the glossary, a changelog): add your entry in its
  sorted place, never at the end, and leave neighbouring lines as they are.
- **An existing ADR**: change it only when your decision supersedes it, and
  then only its status line.

## Evidence

Put screenshots, reports and transcripts in the evidence folder, named
`<what>.png` or `<criterion>-<what>.png`, and link each in your comment as
`evidence:<file name>`. `apply` commits the folder to the `agent-evidence`
branch and fills in the links. An interactive run may also publish an
artifact and link it.

The evidence branch is as public as the repo, and its secret scan reads it.
Capture no secret: a log keeps a token's shape and drops its value
(`"access_token":"<redacted>"`, `Authorization: Bearer <redacted>`), and a
screenshot shows no token, key or password. `apply` also redacts
secret-shaped values from text files before it publishes them, and names
those files in the comment; it can't see into an image.
