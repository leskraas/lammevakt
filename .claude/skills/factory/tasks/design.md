# Design

Draws what the user will see before anyone builds it, and chooses a
direction. A separate critic judges the drawing, so the designer never grades
its own work.

What it hands on is a **sketch**, a designer's drawing, and the `Design`
section, which lists every **match point**: each deliberate choice the build
must match. The sketch's code is thrown away; architecture and implement
build the real thing fresh from the sketch and the match points. **The sketch
owns the look and behaviour, architecture owns the structure, and where they
conflict architecture settles it in the issue.**

## Parts

The orchestrator runs these as subagents, each given the results before it:

1. **Designer**: steps 1–4. Returns the variants, the canvas file and its
   sealed **pick**.
2. **Build cost**, only with more than one variant: a read-only subagent that
   reads the code each variant would touch and rates each `small`, `medium` or
   `large`, with a one-line reason naming that code and any one-way door it
   would open.
3. **Critic**: [design-critic.md](design-critic.md), given the variants, the
   canvas file, the build cost and the designer's pick sealed.
4. **Designer again**: step 5, with the critic's recommendation. Writes the
   result file, the designer's comment first, then the critic's.

Interactive run: the orchestrator publishes the canvas file with the
`Artifact` tool after part 1 and gives the URL to the later parts, which
republish to it.

## Steps

Read-only on the repo: everything you draw goes in the evidence folder, the
canvas as [canvas.md](../references/canvas.md) says. A sketch in the running
app is the one exception, on a throwaway branch (below).

1. **Read where it stands.** The issue: its acceptance criteria, its
   decisions, and on a resumed run the human's answer, which decides over
   everything else. A canvas from an earlier run is linked in its comment;
   read it and every comment on it as feedback (canvas.md, "Feedback"). Done
   when each piece of feedback is something this run changes, or a line in
   your comment saying why not.
2. **Choose the tool** by the question the issue asks:

   | Question | Tool |
   |---|---|
   | Screens the app already has | A sketch in the running app (below) |
   | Screens, flow, layout | `/design` when `design: design` and the run is interactive; otherwise Emil's prototype |
   | Interaction and motion | Emil's prototype, `bredvid-design-engineering:prototype` |
   | Logic and state | Matt's prototype, `bredvid-engineering:prototype`, its logic branch |

   Emil's prototype is user-invoked only: read `SKILL.md` and `PICKER.md` in
   its skill folder (`skills/prototype-ui/` of `bredvid-design-engineering`,
   or `.claude/skills/prototype-ui/` in the repo) and follow phases 1–5 with
   the issue as the brief, building its standalone branch: one self-contained
   HTML file in the project's own tokens.

   **Sketch in the running app** when the issue changes screens that exist:
   the sketch then meets the real data, components, density and navigation,
   and before and after compare like for like. Take Emil's prototype for a
   screen or interaction with no home yet, for variants so far apart that
   each would rewrite the screen, or when the app won't start. To sketch:
   - In your worktree, branch `sketch/<n>-<variant>` from the default branch
     for each variant, and start the app as `docs/agents/verify/README.md`
     says.
   - The branch is a sketch: it is never returned as `branch`, never pushed
     and never a PR. Commit each variant on its branch, so the critic can
     open it; step 5 deletes the branches.
   - Shoot each screen before and after, in each state the issue touches
     (empty, full, error, open sheet), at 390 and 1440 pixels wide, as
     `<variant>-<screen>-<state>-<before|after>-<mobile|desktop>.png`. Beside
     each, the measurements that show the change: the contrast of text and
     controls, Tab presses to the main action, the content width.
     `design-audit`'s `scripts/audit.mjs` measures most of them.
   - Measure only a committed tree: a screenshot or e2e run taken while code
     is being edited proves nothing.
3. **Draw** to the phase's bar (`questions.md`, "The bar"):
   - **Interactive run**: name one axis the criteria leave open (layout,
     density, personality, motion, interaction model, or for logic the state
     model), and make three variants on it, each a direction you could defend
     shipping, with a name, its place on the axis, and one line each on gain
     and cost.
   - **Unattended run, or any run under `poc`**: one variant, the direction
     you would ship, with its gain, its cost, and the worst case beside it.

   On an Operate surface (a screen where the user completes a task: app UI,
   dashboards, editors, admin, settings, tools; `PRODUCT.md` may say which),
   first read `operate.md` and `craft-floor.md` in `design-audit`'s
   `references/impeccable/` (the `bredvid-design-engineering` plugin, or
   `.claude/skills/design-audit/references/impeccable/` in the repo) and draw
   to them; the project's design system wins where they differ.

   **A brand system made for marketing** (a site's dark theme, light body
   weights, large type, decorative accents) is adapted for a dense product,
   not imported. Take its font, logo and illustrations. Set body text and
   tables in weight 400. Measure each accent's contrast on the backgrounds it
   sits on, and use one under 3:1 only as a shape, never as text or as a
   control's only cue. Bringing in its dark theme or decorations is a `po`
   decision. Place a drawn wordmark as its image file, exactly as drawn.

   With `web-guidance` set, build each variant on the guides
   ([web-guidance.md](../references/web-guidance.md)) and name them beside its
   gain and cost. Done when each variant works in the browser with the
   issue's real content.
4. **Canvas.** Write `canvas.html` in the evidence folder as canvas.md says,
   the verdict left to the critic, with a screenshot of each variant at 390
   and 1440 pixels wide (`<variant>-mobile.png`, `<variant>-desktop.png`), or
   a sketch's before and after shots.
5. **Record the choice.** The critic's recommendation is the choice, unless
   the human's answer chose otherwise. Return it as a decision with the
   critic's reason and the rejected variants. Write the `Design` section:
   - the chosen variant's name, the canvas, and its screenshots as
     `evidence:` links, each named by screen, state and width, so QA can
     shoot the build the same way;
   - **Match points**, numbered `M1`, `M2`, ...: every deliberate choice the
     build must match, exact: sizes, weights, spacing, order, copy, states,
     behaviour, and what was rejected and why. A screenshot shows the result
     and loses the intent; the match points carry it.

   Mark the chosen variant `Chosen` and the rest `Rejected` on the canvas,
   and delete any `sketch/` branches. Done when a builder who never saw the
   canvas could match every choice from the match points alone.

## Result

- **outcome**: `forward` (`next` `architecture` when the issue's plan has it,
  else `implement`); `back` with `next` `spec` when the criteria contradict
  each other, saying what spec must change; or `blocked`.
- **sections**: `{"Design": ...}` from step 5.
- **approved**: under `preview: on`, `true` only on a run resumed after the
  sketch's preview whose human answer approved the sketch as it is. An
  answer that asks for a change: change the sketch, leave `approved` out,
  and the owner sees it again.
- **decisions**: the choice, and any other decision the drawing settled.
- **evidence**: the evidence folder.
- **comment**: under `preview: on`, first a link the owner opens on a phone
  (the sketch's URL, or its screenshot as an `evidence:` link) and one line
  on what it shows; then the line `Tool: <tool> · Axis: <axis>`; the canvas and
  screenshots as `evidence:` links; a table of the variants (name, place on
  the axis, gain, cost, build cost); then the critic's verdict, and any
  disagreement with your pick in one line.
