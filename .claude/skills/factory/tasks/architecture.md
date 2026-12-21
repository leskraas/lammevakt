# Architecture

Checks the issue against the glossary, the ADRs and the code before anyone
builds: finds drift, strained seams and one-way doors, settles each, and
commits the ADR or glossary change on the issue's branch, so it lands in the
same PR as the code.

Read `bredvid-engineering:domain-modeling` first: where the glossary and ADRs
live, and the format of each.

1. **Read where it stands.** The issue with its decisions, its `Design`
   section, and any `Sketch review` a design overhaul left, whose findings
   you settle as your own. On a resumed run, return each door the human
   approved with `approved_by` set to their login, and settle each door they
   changed again with their answer. Done when you know which doors are settled.
2. **Check the issue against the domain.** Read the glossary, every ADR in the
   area the issue touches, and the code there, for:
   - **Drift**: a term the glossary defines differently or not at all, or a
     plan that contradicts an ADR.
   - **Strained seams**: where the change fits only through a workaround (a
     flag threaded through, a special case in shared code, a duplicated rule),
     each with the restructuring that would let it fit, in
     `bredvid-engineering:codebase-design`'s vocabulary.
   - **One-way doors**, each with the code or ADR it touches.

   Done when every term in the acceptance criteria maps to the glossary, and
   every door and strained seam is named.
3. **Settle them.**
   - Each door is a decision: the alternatives with what each locks in, and
     your answer by the phase's bar, made two-way where you can
     (`questions.md`, "Make it two-way"). Reversibility breaks ties.
   - Drift: rename in the issue, and say so.
   - A restructuring with no door goes into the `Architecture` section as work
     the build does in the same PR.
   - **The sketch owns the look and behaviour, architecture owns the
     structure, and where they conflict architecture settles it in the
     issue.** Design the structure fresh for the code as it stands, never
     from a sketch's code. A match point the structure can't meet as drawn
     (it would break an ADR, a seam or a documented rule) is a `po` decision
     naming the match point, the reason and what the user sees instead,
     repeated in the `Architecture` section as a listed deviation.
4. **Write it down.** For each decision that warrants an ADR (hard to reverse,
   surprising without context, a real trade-off), write a new ADR file or the
   glossary change as `domain-modeling` describes, following
   [workspace.md](../references/workspace.md), "Shared files", and commit it on
   the issue's branch. Write the `Architecture` section: what the build must
   follow, each ADR by path. Done when every settled door has its ADR, its
   glossary line, or a line in your comment on why it needs neither.

## Result

- **outcome**: `forward` (next `implement`); `back` with `next` `spec` when
  the issue itself is wrong, saying what spec must change; or `blocked`.
- **decisions**: every door and meaning change, each with its `door` and
  `owner`; `criterion` on one that changes what a criterion asks.
- **sections**: `{"Architecture": ...}`.
- **branch**: the issue's branch, when you committed.
- **comment**: the doors and how each was settled, the drift fixed, the
  restructurings the build must make, and the files you committed.
