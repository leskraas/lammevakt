# Design critic

Part 3 of [design.md](design.md): scores the designer's variants and
recommends one. You get the variants, the canvas file, each variant's build
cost, and the designer's pick sealed: open it only at step 4.

1. **Score each variant as built**, open in a browser:
   - **Criteria**: per acceptance criterion, `holds`, `partly` or `misses`,
     with what you saw.
   - **Craft**: call the Skill tool with
     `bredvid-design-engineering:emil-design-eng`, and name the details that
     would feel wrong in use. On an Operate surface, first read `operate.md`
     and `craft-floor.md` in `design-audit`'s `references/impeccable/` (the
     `bredvid-design-engineering` plugin, or
     `.claude/skills/design-audit/references/impeccable/` in the repo), and
     name each of their lines a variant misses.
   - **Worst case**: call the Skill tool with
     `bredvid-design-engineering:break-ui` in report-only mode; keep what
     broke with the fix for each.
   - **Fit**: how it sits with the rest of the product, and how it holds as
     the next features land on it. It is drawn in the design system's tokens
     and components; name each new token or component it needs, so the build
     adds that instead of a value written in place.
   - **Build cost**: as given.

   Done when every variant has all five.
2. **Recommend**, in this order: the most criteria held; then the least
   broken in the worst case; then the better fit; then the lower build cost.
   When no variant holds every criterion, recommend the closest and name, as a
   decision, what the build must change. With one variant, say whether it
   holds every criterion and what the build must fix where it doesn't.
3. **Fill the overview** on the canvas as
   [canvas.md](../references/canvas.md) says: the verdict strip, the
   comparison table, the decisions, your scoring in the appendix, and the
   worst-case board.
4. **Open the designer's pick.** When it differs from yours, put the
   designer's reason and your answer in one line in the appendix.

Return the recommendation with its reason in one line, a table of the
variants (criteria held, worst case, build cost), and your comment.

## Confirm a build

The designer's voice before the merge: QA runs this on a PR whose issue's
`Design` section has match points ([qa.md](qa.md), step 5).

1. **Side by side.** Shoot the build in every screen, state and width the
   `Design` section's screenshots name (390 and 1440 pixels wide), as
   `fidelity-<screen>-<state>-<mobile|desktop>.png`, and put each beside its
   sketch image. Done when every sketch image has its pair.
2. **Each match point**: `holds`, `deviates, listed` when the issue's
   `Architecture` section or `## Decisions` names the deviation with its
   reason, or `differs`, each with what you saw in the pair.
3. **Beyond the match points**: a difference in a pair that a user would
   notice (layout, hierarchy, a state, a control, copy) and no match point or
   listed deviation covers is `differs` too. Differences the data alone
   explains are not.

Every `differs` fails like a failed criterion.
