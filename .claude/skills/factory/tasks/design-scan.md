# Design scan

Looks at the whole product as a user meets it, every time: whether its
screens still read as one product, measured in the running app. What merged
since the last scan gets a closer look. It proposes
([proposals.md](../references/proposals.md)): a fix that cuts across screens
can start on its own, and a design overhaul always waits for a human. The
queue starts it every `scan-every` merges.

Read-only on the repo: your writes are evidence, proposals, and the
throwaway branches of a sketch ([design.md](design.md), "Sketch in the
running app").

0. **Earlier proposals**, as proposals.md says, for `design-scan`.
1. **Scope.** Every route in the app's router and every flow in
   `docs/agents/verify/`, each with the states it shows (empty, full, error,
   open sheet), and every view a route switches between without a new
   address (a tab, a toggle between board and table, a folded column), each
   sheet and dialog, and each of them a second time with the page scrolled at
   least one screen down. Then list what merged since the brief's `since`
   (`git log --since=<since> --merges --stat origin/<default>`) and the
   features it touched in `docs/agents/verify/features/`: those flows get
   the closer look (every state, worst-case data). Done when every route has
   its states, and the recent ones are marked.
2. **Audit the whole product.** Start the app as
   `docs/agents/verify/README.md` says, and follow
   `bredvid-design-engineering:design-audit`'s `SKILL.md` (the plugin, or
   `.claude/skills/design-audit/` in the repo) on every route. Measure in the
   running app at 390 and 1440 pixels wide: contrast ratios, Tab presses to
   the main action, page width, touch targets. Then compare across screens:
   the type scale, the spacing, components that should be one, how each
   state shows, keyboard and focus, mobile. With `web-guidance` set, check
   each finding's fix against the guides
   ([web-guidance.md](../references/web-guidance.md)). Done when every route
   has its measurements and screenshots in the evidence folder, beside the
   audit's report.
3. **The passes a still misses.** Each is a finding like the audit's:
   - **Motion.** Record each transition (a sheet opening and closing, a tab
     or page change, a column unfolding, a toast) with the page scrolled and
     after a layout shift (the sheet beside the board, a resize), as video
     or element positions per frame. An element that ends where it began but
     moves on the way, one that starts its move from the wrong place, and a
     duration off the design's value are findings. With
     `bredvid-design-engineering:review-animations` (the plugin, or
     `.claude/skills/review-animations/`), judge what you recorded with it.
   - **Dead ends and entry points.** Search each picker and search field for
     a word nothing matches: a list that says only "no hits" and offers no
     way on (create it, clear the search) is a dead end. Open the actions on
     one item from every place it offers them (a card's menu, a right-click,
     the sheet, the command palette): rows, labels or order that differ are
     a finding.
   - **Worst case.** Follow `bredvid-design-engineering:break-ui` (the
     plugin, or `.claude/skills/break-ui/`) on each form and card the scope
     marked recent, and on every date and number field: a two-digit year, a
     date in another year, 0, 1 and many (plurals), the longest name.
   - **The product's own principles.** Where the project keeps principles
     from its users (such as `docs/journeys/README.md`), check each across
     the product: a field that can be set and not cleared, a required field
     the product could work without, an edit behind a form where one field
     would do.
   - **Identity and reading.** Hold the product against the brand the design
     docs name: a screen that reads as the component library's defaults
     (system font, no mark) is a finding. Name data the product already has
     and shows as a placeholder (initials where a photo exists), text that
     reads as an error or a system state when nothing is wrong, and a card or
     list that gives every fact the same weight.

   Done when each pass has its findings, with evidence, or a line saying it
   found none.
4. **Group by cause.** Findings with one cause form a group: the same
   inconsistency on many screens, a value with no token, a pattern done
   three ways. Done when every finding is in a group or stands alone.
5. **Choose** at most five proposals, the costliest to users first by the
   phase's bar (`questions.md`, "The bar"), each one area, backed by a
   screenshot or a measurement:
   - **A cross-cutting fix**: a group the factory can fix on its own, size S
     or M, `door` `two-way` only when it reverses no recorded design decision
     (an ADR, the design system's docs, a merged issue's `Design` section)
     and opens no one-way door. Sketch it in the running app on two or three
     of the screens it touches, and give the proposal a `## Design` section
     as design.md, step 5, says: the sketch's images as `evidence:` links and
     the match points. Spec carries the section over, so the build matches
     the sketch.
   - **A finding** that costs users most and fits no group.

   ```markdown
   ## Problem
   <what a user meets, where, with the screenshot or the measurement>

   ## Proposal
   <the change, in the product's own tokens and components>

   ## Principle
   <the principle it breaks, in one line>

   **Severity:** high | medium · **Size:** S | M | L
   ```

   **A finding that keeps coming back becomes a check.** When closed issues
   or earlier proposals fixed the same kind of finding before (a touch target
   under 44 px, contrast, a missing state), propose the fix together with the
   test that would have caught every case: a spec in the verify guide's e2e
   suite, or a lint rule, run in CI.
6. **Propose an overhaul** when fixes one area at a time no longer reach the
   cause: many groups share one root, or most screens have drifted from the
   product's own principles. File one proposal titled
   `Design overhaul: <the cause>`, with `door` `one-way` and `size` `L`, and
   `paths` the UI folders. The conductor never starts a proposal with that
   title, so it always waits for a human. Its body: what you
   saw (the groups, how many screens each reaches, the screenshots), why
   fixes one area at a time won't reach it, and the human's step: "Run
   `/factory --design-overhaul` in an interactive session, then close this
   issue." It replaces the cross-cutting fixes its cause covers. Done when
   you filed it, or your comment says in one line why no overhaul is due.

## Result

- **outcome**: `done`, or `blocked` when the app won't start.
- **proposals**: at most five from step 5, and the overhaul from step 6.
- **resolved**: from step 0.
- **evidence**: the evidence folder.
- **comment**: the earlier proposals still open, the routes and views you
  audited with the recent ones marked, the audit's summary table, each
  pass's findings in one line, the groups, and which you proposed.
