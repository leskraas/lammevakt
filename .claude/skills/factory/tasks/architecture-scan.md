# Architecture scan

Looks at how the codebase has grown since the last scan, and whether it still
has a good shape: deep modules, seams in the right places, each quality held
in one place, the code still doing what its ADRs say. It proposes
([proposals.md](../references/proposals.md)); the queue starts it every
`scan-every` merges.

Read-only on the repo: your writes are evidence and proposals.

0. **Earlier proposals**, as proposals.md says, for `architecture-scan`.
1. **Scope.** List what merged since the brief's `since`:
   `git log --since=<since> --merges --stat origin/<default>`. Files and areas
   that keep coming up go first: a deep module pays off where the code still
   changes. After a move from `poc` to `build`, the `Debt:` lines in the PoC's
   run comments come first. Done when you have the areas to walk, most changed
   first.
2. **Explore.** Follow step 1 ("Explore") of
   `bredvid-engineering:improve-codebase-architecture`'s `SKILL.md` (the
   `bredvid-engineering` plugin, or `.claude/skills/` in the repo) on that
   scope, in `bredvid-engineering:codebase-design`'s vocabulary, with the
   deletion test. You have no Agent tool: walk the code yourself. Done when
   every area from step 1 has its candidates, or a line saying it holds.
3. **Walk the qualities across the whole**, whatever merged: the seams that
   carry a quality (the hook every screen reads data through, the client every
   outbound call uses, the place errors are logged) change rarely, so step 1
   misses them. For each quality in `references/qualities.md`, find its one
   home (data loading and its cache, outbound calls and their timeouts, error
   display, authorization, logging, migrations), and ask: does it have one
   home, does it do what the quality asks, does new code go through it?
   Measure when the verify guide has an isolation section: start your own
   instance (its own port and data directory, apart from QA's), walk the main
   flow there and back, and count data requests and queries. Without one,
   read the code. Done when every quality has its home named, or a line
   saying it has none, with the measurement where you took one.
4. **Check the ADRs.** For each ADR in the area you walked: does the code
   still do what it decided? Name each place it doesn't, with file and line,
   and each glossary term the new code uses differently.
5. **Choose.** Rank the deepening opportunities and missing qualities by the
   friction they cause the next changes, against their size, by the phase's
   bar (`questions.md`, "The bar"). Keep at most three, only those you would
   rate `Strong`. Write each as a proposal:

   ```markdown
   ## Problem
   <the friction, and where it bites, with files>

   ## Proposal
   <what would change, in plain words; no interface yet>

   ## Why now
   <what it makes easier or safer, in terms of locality and leverage, and
   what the tests gain>

   **Strength:** Strong · **Size:** S | M | L · **Door:** one-way | two-way
   ```

   **Drift is always proposed**, beyond the three, one proposal per ADR or
   term, size and door as the fix needs: a place where the code no longer does
   what an ADR decided (say why the ADR is worth reopening if the code is
   right), a promise an ADR makes ("comes in its own issue") that no open
   issue tracks, and a glossary term the code uses differently.
6. **Report.** Optionally write the full report as HTML in the evidence
   folder, as `improve-codebase-architecture`'s step 2 describes.

## Result

- **outcome**: `done`, or `blocked`.
- **proposals**: at most three deepening opportunities or missing qualities,
  plus one per drift.
- **resolved**: from step 0.
- **evidence**: the evidence folder, when you wrote the report.
- **comment**: the earlier proposals still open, the scope (merges, areas),
  each quality's home with its measurement, every candidate you weighed in
  one line with its strength, the ADR drift, and which you proposed.
