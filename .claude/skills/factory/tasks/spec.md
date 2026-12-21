# Spec

Turns an idea, a bug report, a proposal or an explored issue into one
**standard issue**: the problem, acceptance criteria someone else can check,
the scope, and the tasks it needs next. Under `supervised` a human approves it
before anything is built.

Read-only on the repo: everything you write goes in the result.

1. **Read where it stands.** The issue with its comments, an explore run's
   among them. On a resumed run, the human's answer since the last wait is
   settled: build on it. Done when you know what the issue asks and what has
   been answered.
2. **Triage.** Follow `bredvid-engineering:triage`, steps 1 and 3 ("Gather
   context", "Verify the claim"): the glossary and ADRs, any existing
   implementation, `.out-of-scope/`, and a reproduction of a bug explore
   didn't reproduce. Done when you can name the user, the problem, and what
   the codebase already does about it.
3. **Settle the open questions** where a wrong guess changes what gets built,
   in the spirit of `bredvid-engineering:grill-with-docs`: one decision per
   question, most important first, each sharpened against the glossary and
   answered from the codebase where it can be. Done when each is a decision
   with its door and owner.
4. **Write the standard issue**, in the glossary's terms:

   ```markdown
   ## Problem

   <who has the problem and what it costs them, from the user's side>

   ## Acceptance criteria

   - [ ] <observable behaviour QA can check, one per line>

   ## Scope

   <what is in; then **Out of scope:** what is deliberately out>

   <details><summary>Original input</summary>

   <the body as it was before the first spec run>

   </details>
   ```

   Carry over `## Decisions` and every other `##` section the body has. Each
   criterion is product behaviour that solves the problem, checkable by
   someone who didn't write it; process ("merges cleanly", "CI is green")
   belongs to other tasks. Each quality in `references/qualities.md` the
   change touches becomes a criterion starting **Quality:**, with its measure
   ("Quality: returning to the list within 30 s sends no data request").
   Aim at the phase's bar (`questions.md` and `qualities.md`, "The bar").
   Done when every criterion passes that test and every quality is a
   criterion or untouched by the change.
5. **A criterion sent back.** When implement, review or architecture sent the
   issue here with a decision on a criterion (its `## Decisions` line says
   "changes acceptance criterion <n>", its answer the proposed text): rewrite
   that criterion to what was decided, keep the old text under «Original
   input», and return it as a `po` decision (under `doors` it waits for the
   PO). With an open PR, go `forward` with `next`: `qa` when the build already
   does what the new text asks, `review` when it needs another read,
   `implement` when it must change (the conductor turns `qa` into `review`
   until review has passed the current head). Skip steps 6 and 7.
6. **Plan** the tasks before `implement`: `design` when a user sees or touches
   something new and the body has no `Design` section with match points yet
   (a scan or a design overhaul may have sketched it), `architecture` when it
   touches a seam, the schema, an ADR or a dependency, or carries a sketch,
   narrowed by the phase's bar. Review and QA always run.
7. **Size.** One issue is one PR a reviewer can read: about twelve criteria
   at most. A bigger one becomes `tickets`, following
   `bredvid-engineering:to-tickets` steps 1–3: vertical slices in the standard
   shape, each with its own criteria, the `Design` match points and sketch
   images it builds, and, in `depends_on`, the earlier slices it waits for,
   counted from 0. Each ticket becomes its own issue and PR; the
   parent's body stays the overview, and the factory closes it when its last
   ticket merges.

## Result

- **outcome**: `forward`, or `blocked`.
- **body**: the standard issue.
- **next**: after step 5 only: `qa`, `review` or `implement`.
- **plan**: the tasks from step 6, possibly empty.
- **tickets**: from step 7, when the issue is too big for one PR.
- **decisions**: from steps 3 and 5.
- **comment**: what changed in the issue, the decisions, and with tickets the
  slices in order.
