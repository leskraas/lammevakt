# Design canvas

One canvas per issue: one self-contained HTML file, `canvas.html` in the
design task's evidence folder. In an interactive run the orchestrator
publishes it as an artifact, and later runs republish to the same URL. The
designer draws the variants; the critic fills the verdict. A reader knows the
verdict in five seconds and the whole canvas in two minutes.

## Boards, in order

1. **Overview**, always first:
   1. **Verdict strip**: one line of chips: recommendation, round, open
      decisions, risk. Before the critic runs, the first chip is
      `Critique pending`. Example:
      `Recommended: Calm · run 2 · 1 decision · two-way door`.
   2. **One picture**: the recommended variant at full size, or a
      before/after against today's screen, with a one-line caption.
   3. **Comparison table**: one column per variant; rows for axis position,
      gain, cost, criteria held, worst case, build cost, status. Each cell a
      value or a short phrase.
   4. **Decisions**: one line each: the question, then the recommended answer.
   5. **Appendix**, collapsed (`<details>`): the critic's scoring per
      criterion, the designer's disagreement, the method, rejected directions,
      code paths, routes and variant codes.
2. **One board per variant**: the variant at full size in realistic context,
   working. With Emil's prototype, its picker, one variant at a time; with
   Matt's logic prototype, the state model and a transcript of a run; with a
   sketch in the running app, before and after side by side at both widths,
   each with its measurements.
3. **Worst case**: each variant with `break-ui`'s worst-case data, behind its
   "Demo data / Worst case" toggle.
4. **Earlier runs**, collapsed, newest first.

Say each point once. At most 600 words above the appendix.

## Status chips

Every variant and run carries one: `Current`, `Chosen`, `Rejected` or
`Superseded`. A new run moves the last run's boards to **Earlier runs** as
`Superseded`; its own variants are `Current`. A choice marks one variant
`Chosen` and the rest `Rejected`.

## Feedback

Feedback on the canvas feeds the next design run; only a comment on the issue
moves the flow on. Read every artifact comment since the last run, and diff
the published canvas against the file the last run wrote: a board that
differs was edited by a human, the clearest feedback of all. When you can't
read the artifact, say so in your comment.
