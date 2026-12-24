# Rules digest: leskraas/lammevakt#132 (closes #56)

Range: `git diff origin/main...origin/agent/56-one-lambings-page` (base `cb761c5`, head `ab966b5`), 11 files,
+363/-16, all in `pocs/fodselsuret/` except `docs/agents/verify/features/fodselsuret.md`.

Each rule is quoted from `origin/main` with its path and heading. Open the source only to check a rule you are about to
cite. The spec is issue #56: its criteria, match points and `## Decisions` are not repeated here.

**Settings** (`docs/agents/factory.md`): `check: scripts/check-pocs.sh` (for this PR `scripts/check-pocs.sh fodselsuret`,
which runs `vite build && tsc && playwright test`). `design-lint` and `web-guidance` are not set. `phase: poc`.
There is no `docs/agents/review.md`, no `CODING_STANDARDS.md`, no repo skills in `.claude/skills/`, no linter or
formatter config in the POC, and no CI workflow. Code style has no written rule beyond what stands below.

## 1. Repo rules

`AGENTS.md`, intro
> Screens are Norwegian; everything else (code, docs, issues, PRs, commits) is English.

`AGENTS.md`, Layout
> `docs/design/`: the design system. Every task that draws or builds a screen reads its `README.md` first.

`AGENTS.md`, Rules for agents
> Guard files are `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md` and `docs/agents/factory.md`. Never weaken one to get green, and name every change to one in the PR.
> Never read `.env*`, never use a production URL or key locally.
> New dependencies get an exact version.
> GitHub Actions minutes are scarce: run checks locally, and never add a scheduled, matrix or e2e workflow (see `docs/agents/factory.md`).
> Camera credentials and FTP passwords are secrets: never in code, issues, logs or screenshots. Pictures from the barn are personal data when people are in them; keep them out of the repo.

(The diff touches no guard file and no `package.json`.)

`docs/agents/factory.md`, This project's choices
> **Phase `poc`: quick and bold.** Each POC proves its idea end to end at the first farm, as the quickest thing that shows it working. Shortcuts are `Debt:` lines, the first work when a POC moves to a durable stack.
> tests use generated or clearly labelled sample images.

`docs/agents/domain.md`, Use the glossary's vocabulary
> When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

`docs/agents/domain.md`, Flag ADR conflicts
> If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

`docs/agents/verify/README.md`, intro
> Each POC has its own file in `features/`: how QA launches it, drives it on a phone viewport with Playwright, and what counts as evidence.

(So `docs/agents/verify/features/fodselsuret.md` must be true at the head. The request budgets in the README are for
`fjosopptakeren` only; Fødselsuret has none there.)

## 2. ADRs

#56 cites none by number. These bear on the diff.

`docs/adr/0001-a-poc-workshop-one-app-per-idea.md`, Decision
> POCs share no engine. Shared code is extracted only when a second POC needs the same thing.

`docs/adr/0002-stack-and-hosting.md`, Decision
> **App:** each POC is a TanStack Start app (React, TanStack Router, Vite) on Vercel Hobby, with Neon Postgres on the free tier when it keeps data, as in M8 (M8 ADR 0002, 0003). Packages get exact versions.
> **Phone:** a web app on the home screen with web push. No native app.

`docs/adr/0005-one-action-registry.md`, Decision (the undo on the page)
> **One registry.** Everything that changes a lambing is a named action with checked input, and `runAction` is the only way to run one. The screen's server functions call it; detection and a chat will call the same one.
> **What can be undone is undone by an action too**, and that is logged as well. The log is never rewritten.
> **Grown by need.** Each POC defines only the actions it uses. No chat, no MCP, no agent and no shared package now.

`docs/adr/0005-one-action-registry.md`, Consequences
> Rules that must hold whoever acts live in the action, not on the screen.

`docs/adr/0006-one-farm-code-opens-every-app.md` (the new address `/fodsel/<id>`)
> So a phone gets into a POC's app with one code for the whole farm, `FARM_CODE`, typed once.

Its title: «One farm code opens every app, and every address is shut by default».

## 3. The POC's own invariants

`pocs/fodselsuret/README.md`
> Which clock runs, since when and against which limit is decided in one place, `runningClock` in `src/clock.ts`: the last step logged.
> These taps live in `src/unsaved.ts`, outside the list, until the page is reloaded.
> After each change a bar names what was saved, with «Angre», which takes back that step and only while it is the last one. The bar goes at the next tap on a step or a start.
> The bar follows the list: a step that is gone from its lambing is undone, whatever was answered. An undo the server refuses stays with its reason until «Forkast» (`src/Undo.tsx`).
> Every change goes through `runAction` in `src/actions.server.ts` and leaves a row in the table `action_log`: the action, who acted, the lambing and the time (ADR 0005).

`docs/agents/verify/features/fodselsuret.md` on main, Driving it with Playwright
> An undo is a POST with the lambing's id and the step's own id, which the list has. Replayed, it takes back nothing more.
> `pocs/fodselsuret/e2e/water-bag.spec.ts` runs axe on the list with a logged «Vannblære»: no `serious` or `critical` finding.

## 4. Glossary (`GLOSSARY.md`)

> **Lambing** (_lamming_): a ewe giving birth, from the first straining to the last lamb.
> **Straining** (_pressveer_): the ewe's contractions as she pushes the lamb out. The straining clock starts when the farmer says the lambing has started.
> **Water bag** (_vannblære_): the sac that shows before the first lamb. The Nortura limits count from it.
> The app says how long it has gone on; the farmer judges.
> **Action** (_handling_): one named change to a lambing, such as starting it or logging a step. Every caller uses the same actions (ADR 0005).

(The approved screens say «fødsel», which `docs/design/README.md` also uses: «Fødsler».)

## 5. Design system (`docs/design/README.md`)

Precedence: #56 says that its match points win over the pictures. The design README says of itself:
> Where this differs from an earlier sketch on an issue, this wins.
> POCs share no code (ADR 0001): copy the tokens and the parts a POC uses into it. Never import from this folder.

The idea
> **Say only what we know.** An old picture looks old. What we don't know is dashed or dotted.
> **Amber means a limit is passed**: a Nortura limit, or 10 minutes without a picture. Nothing else is amber. There is no red and no green.
> **Never tell the farmer what to do.** Only the time and the limit.
> **Buttons don't move**, and everything can be undone.

Words
> Screens are in Norwegian bokmål, with the terms in `GLOSSARY.md`.
> Never «hjelp», «ring», «bør» or «skynd deg» in an alert or a status.
> A button says what the farmer would say, in at most three words.
> Clock: 03:12. Duration: «45 min», «2 t», «2 t 10 min», whole minutes rounded down.
> At most 90 words on a screen.

Colour
> `raised` | A surface on the ground: a lambing, a list
> `pressed` | A button while pressed, the undo bar, the chosen segment
> `line` | A hairline between rows inside one surface, never around anything
> `edge` | The border of a field, and dashed or dotted shapes for the unknown
> `text` | Numbers, names, body text and the focus ring

Token values in `docs/design/tokens.css`: `--line: #2f3630`, `--edge: #737d74`, `--raised: #1a1f1b`, `--pressed: #3a443b`.

Type (role, size / weight, tracking)
> The phone's own font, always with `font-variant-numeric: tabular-nums`.
> Screen title | 22 / 600 | −0.015em
> Body and fields | 17 / 400
> Buttons | 16 / 600, the light one 17
> Facts and captions | 15 / 400

(#56 M16 sets this page's own sizes: name as h1 24/600, h2 «Steg» 17/600.)

Shape and depth
> One column, 16 px side margin, at most 600 px wide.
> Three levels, no more: ground, surface (`--shadow-surface`), and lifted above something else (`--shadow-lifted`, the undo bar only).
> Surfaces have 18 px corners, buttons and fields 12, thumbnails 8.
> Never put a surface inside a surface; the dashed frame for an unsaved step is the only exception.
> Touch targets are at least 48 px high, and 56 for buttons used in the barn. A text-only button is at least 44 px wide.

Parts
> **Lambing** (`lv-lamb`, `lv-steps`). Always name, number, facts, line, steps.
> A long name wraps.
> **Back link** (`lv-btn lv-bare lv-back`). In the header: an arrow on the left and the name of the page it goes to.
> **Button** (`lv-btn`, `lv-main`, `lv-bare`, `lv-logged`). Light, ordinary or text only, and one light button per screen. Buttons have no border; fields do. `lv-bare` is only the look: a link to another page is a way-in or a back link.
> An undo that did not get through, or that the server refused, makes it dashed and without the check (`lv-undo lv-undo-failed`): «er ikke angret.» with «Prøv igjen», or with the reason and only «Forkast».
> **Not saved** (`lv-unsaved`). A dashed frame: what was not saved, its time, and that no clock is running, or since when the old one runs. «Prøv igjen» keeps the time of the first tap. A step the server refuses has the reason instead of the clock, and only «Forkast». Not amber.
> **Tabs** (`lv-tabs`). Fjøset, Natta, Fødsler, Varsler. For the merged app only: a POC on its own has no tabs.
> Icons are 2 px strokes on a 24 px grid, always beside a word.

Motion
> A press answers in 120 ms (`pressed`, scale 0.98). A new row holds the `control` tone for 1.6 s. Taps are ignored for 600 ms after a list changes order. Nothing else moves. With reduced motion there is no scaling or fading.

`docs/design/components.css`, the parts the diff copies: `.lv-back` (margin-left −8px, padding 0 14px 0 4px),
`.lv-steps` (columns `minmax(0,1fr) minmax(0,1fr) auto`, gap 8px, margin-top 16px), `.lv-list` (`raised`, radius 18px,
padding 0 16px, overflow hidden, `--shadow-surface`), and `text-decoration: none` on `.lv-btn`.

## 6. Match points #56 carries over

«The match points of #11, called `#11 M…`, hold as the app has them today.» The ones the page and «Endre» touch:

Issue #11, Design
> **M10 Name is optional.** An empty field gives «Uten navn». The same name may be used twice; the start time tells them apart. Names wrap and are never cut.
> **M13 Taps wait.** Taps on the list are ignored for 600 ms after every answer and every time the list changes, so «Ferdig» can't land on the wrong ewe.
> **M14 The other phone.** The list is fetched when the app is opened and each time it is shown again. No live updates.
> A start more than 20 hours old shows its date: «startet 5. april 00:50».
> Focus ring 3 px `text`, 2 px out. Nothing else moves.
> **M20 Words.** Only the time and the limit. Never what to do: no «hjelp», «ring» or «bør».

Issue #12, Design (the parent #56 was cut from; #56's own text wins)
> Nothing in the row moves or disappears.
> A step and its time never split over two lines; a long name wraps.
> **M13 Refused by the server** (critic; not in the sketch). Never silent, and it stays until «Forkast», also after a refresh.

Out of scope in #56, so a finding that asks for it is not one: setting a time and «Endre tid» (2g), finished lambings (2h).

## 7. The bar for findings (`phase: poc`)

From the `bredvid-factory` plugin, `references/questions.md`, The bar:
> Back to `implement` only for a high or critical finding on the happy path, a secret or a one-way door; the rest are debts.
> The `build` bar still holds where the PoC reaches past itself: data someone keeps, a secret, an API or service outside the repo.

The Standards reader also reads the plugin's `references/qualities.md`, as the review task says.
