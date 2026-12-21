# Design overhaul

A design pass over the whole product, started only by a human with
`/factory --design-overhaul [<reference product>]` in an interactive run. A
design scan may propose one; it never starts one. The overhaul audits every
screen, ranks what to change, sketches the changes in the running app while
the human follows and decides, has the sketch read by an architect who never
saw it made, and files one issue per area.

The sketch is never merged. Each issue goes through spec, architecture and
implement, which build it fresh to its match points: **the sketch owns the
look and behaviour, architecture owns the structure, and where they conflict
architecture settles it in the issue.**

## Parts

The orchestrator runs each part as a fresh subagent, one after another, each
bound by the brief's lines (`references/brief.md`: AGENTS.md, CLAUDE.md, the
domain and stack docs, questions.md, workspace.md) and writing to the
evidence folder `$S/evidence/overhaul`. Between parts the orchestrator talks
with the human: this task waits on them, as no queued task does. Without the
`Artifact` tool, stop and say so.

The orchestrator publishes one Artifact, the **overhaul page**, after part 3,
and republishes it after each batch, with canvas.md's status chips; the
human's comments on it are feedback ([canvas.md](../references/canvas.md),
"Feedback").

1. **Research**, only when the human names a reference product: follow
   `bredvid-engineering:research`'s method on that product's own published
   design principles, and write `principles.md` in the evidence folder: each
   principle, its source, and the test a screenshot of this product passes
   or fails. Done when every principle has a source and a test.
2. **Audit** the whole product as [design-scan.md](design-scan.md), steps 1
   to 4, says, judged also against `principles.md`. Done when every route
   and state has its screenshots at 390 and 1440 pixels wide, its
   measurements and its findings, grouped by cause.

   With `docs/agents/verify/personas.md`, the orchestrator also runs the
   [user tests](user-test.md) on the default branch, host then personas,
   as the **baseline**: each task's outcome, actions against par, wait,
   dead ends, wrong turns and found the way. The audit reads their
   findings beside its own.
3. **Proposals.** Rank the groups into proposals, costliest to users first:
   each one change in the product's tokens and components, with the screens
   it reaches, the principle, the evidence, severity and size. Sort them
   into **areas**, each a part of the product one issue can build (navigation,
   lists, forms). The orchestrator publishes the overhaul page with the
   proposals by area, and the human chooses which to sketch and in what
   order. Done when the human has chosen.
4. **Sketch**, three to five proposals per batch, one subagent per batch, on
   one throwaway branch `sketch/overhaul` in the running app, as
   [design.md](design.md) says ("Sketch in the running app", and its rule for
   a brand system made for marketing). Each batch commits, then shoots before
   and after with the measurements, and writes each proposal's match points
   (design.md, step 5). The orchestrator republishes the page with the
   batch's board first, and the next batch starts from the human's feedback.
   With a baseline, the orchestrator then runs the user tests whose steps
   pass through screens the batch changed, hosted from `sketch/overhaul`,
   and the page shows each beside its baseline: before and after for
   users, not only for screenshots.
   Repeat until the human says the design has landed. Done when every chosen
   proposal is `Chosen` or `Rejected` on the page.
5. **Architecture review** by a fresh subagent that saw none of the
   sketching: give it `git diff origin/<default>...sketch/overhaul` and the
   repo, and none of the batch reports or the conversation. It reads the diff
   as [architecture.md](architecture.md), step 2, reads an issue (drift,
   strained seams, one-way doors), and against every rule in
   [review.md](review.md), "UI checks". Each finding: the file and line, the
   rule or ADR it breaks, what the build must do instead, and its area. Done
   when every file in the diff is read and each finding names its rule.
6. **Issues**, one per area with a chosen proposal: put the area's sketch
   images in `$S/evidence/overhaul/<area>/`, write the body below, and run
   `$D new <o>/<r> --title <title> --body-file <file> --me <me> --label agent:spec --evidence $S/evidence/overhaul/<area>`.
   Then delete the `sketch/overhaul` branch. Done when every area has its
   issue.

   ```markdown
   ## Request
   <what changes for the user in this area, and why: the principle and the
   audit's evidence>

   ## Design
   <the overhaul page's link and the area's board; the sketch images as
   `evidence:` links, each named by screen, state and width; the match
   points, M1, M2, ...>

   ## Sketch review
   <the architecture review's findings for this area, each with its rule>

   ## How to build this
   The sketch owns the look and behaviour, architecture owns the structure,
   and where they conflict architecture settles it in the issue. The
   sketch's code stays unmerged: build fresh to the match points.
   ```

## Report

The overhaul page's link, one line per issue (number, area, match points,
review findings), the user tests against their baseline, the proposals the
human rejected, and the handoff ([handoff.md](../references/handoff.md)).
With a baseline, the handoff's **After that** says that `/factory --scan
usage`, once the area issues have merged, measures the same tasks on what
was built.
