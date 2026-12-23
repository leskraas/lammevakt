# Rules digest: PR #67, issue #59

Range `origin/main...HEAD`, head `50eb317`. Diff command:
`git diff origin/main...HEAD -- . ':!pocs/fjosopptakeren/pnpm-lock.yaml'` (read the lockfile only for versions).

Each rule is quoted, with its path, line and heading. Lines marked "Note" are pointers, not rules. The spec is issue
#59's body; where a rule and the spec's text below differ, see "Which text wins". Open a source only to check a rule
you are about to cite.

## Settings

- `docs/agents/review.md`: does not exist. `CODING_STANDARDS.md`: does not exist. `.claude/skills/`: does not exist
  (no repo convention skills).
- `check`: `scripts/check-pocs.sh` (`docs/agents/factory.md`, `factory` block). For this POC:
  `scripts/check-pocs.sh fjosopptakeren`, which runs `pnpm install --frozen-lockfile`, then `pnpm check`.
- `design-lint`: not set, so no lint ran and there is no lint report.
- `web-guidance`: not set.
- `phase: poc`, `autonomy: supervised`, `merge: human`.

## Which text wins

- `docs/design/README.md:3` (Design system):
  > Design and implement tasks start here. Where this differs from an earlier sketch on an issue, this wins.
- Issue #59, Design:
  > Where the sketch and `docs/design/README.md` differ, the match points below win.
- Issue #59, Design:
  > **Differs from `docs/design`, on purpose:** no `lv-fade`, and `contain` where `components.css` has `cover`, so no part of the picture is hidden.
- Issue #59, Design:
  > **New parts, as classes and not inline:** the dashed first-picture frame and the 50 px number row. No new tokens.
- `docs/design/README.md:14` (Design system):
  > `screens.html` shows the look, not the scope: the issue's spec decides which screens and fields a POC gets.

## Whole repo

- `AGENTS.md:4` (lammevakt):
  > Screens are Norwegian; everything else (code, docs, issues, PRs, commits) is English.
- `AGENTS.md:45` (Rules for agents):
  > Guard files are `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md` and `docs/agents/factory.md`. Never weaken one to get green, and name every change to one in the PR.

  Note: the diff touches none of them.
- `AGENTS.md` (Rules for agents):
  > Never read `.env*`, never use a production URL or key locally.
- `AGENTS.md` (Rules for agents):
  > Never use `--no-verify` and never force push.
- `AGENTS.md` (Rules for agents):
  > Never run `npx`, `npm exec`, `pnpm dlx` or `bunx` without an exact version. New dependencies get an exact version.
- `AGENTS.md` (Rules for agents):
  > GitHub Actions minutes are scarce: run checks locally, and never add a scheduled, matrix or e2e workflow
- `AGENTS.md` (Rules for agents):
  > Camera credentials and FTP passwords are secrets: never in code, issues, logs or screenshots. Pictures from the barn are personal data when people are in them; keep them out of the repo.
- `AGENTS.md` (Background):
  > New research goes into the wiki, never into this repo.

## Words

- `docs/agents/domain.md` (Use the glossary's vocabulary):
  > When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.
- `docs/agents/domain.md` (Flag ADR conflicts):
  > If your output contradicts an existing ADR, surface it explicitly rather than silently overriding
- `GLOSSARY.md` (Glossary):
  > **Farmer** (_bonde_): the person who keeps the sheep and gets the alerts.
- `GLOSSARY.md` (Glossary):
  > **Camera** (_kamera_): the farmer's own camera in the barn. We never install one.
- `GLOSSARY.md` (Glossary):
  > **Picture** (_bilde_): one still from a camera, stored with its camera and time. Pictures are personal data: never in the repo.
- `GLOSSARY.md` (Glossary):
  > **FTP receiver** (_FTP-mottaket_): our own program that takes the camera's uploads (ADR 0002). One upload-only account per camera.

## Architecture and stack

- `docs/adr/0001-a-poc-workshop-one-app-per-idea.md` (Decision):
  > POCs share no engine. Shared code is extracted only when a second POC needs the same thing.
- `docs/adr/0001-a-poc-workshop-one-app-per-idea.md` (Consequences):
  > Duplicate code across POCs is expected and cheap to delete.

  Note: so code repeated from `pocs/fodselsuret/` is not a finding on its own.
- `docs/adr/0002-stack-and-hosting.md` (Decision), cited by the spec:
  > **App:** each POC is a TanStack Start app (React, TanStack Router, Vite) on Vercel Hobby, with Neon Postgres on the free tier when it keeps data, as in M8 (M8 ADR 0002, 0003). Packages get exact versions.
- `docs/adr/0002-stack-and-hosting.md` (Decision):
  > **Phone:** a web app on the home screen with web push. No native app.
- `docs/adr/0003-pure-software-cameras-call-out.md` (Decision):
  > Every source turns into the same thing for the rest of the system: a picture with a camera ID and a time.
- `docs/adr/0004-pictures-stay-on-the-receiver.md`:
  > So the receiver keeps every picture and its time on its own disk, and the app asks it over HTTP, with a shared key, for the newest picture, a period or the numbers. Only marks and the phones with alerts on go to Neon.
- `docs/adr/0004-pictures-stay-on-the-receiver.md` (Consequences):
  > When the receiver is down, the app has no pictures to show, and no blind alert is sent: nothing else watches for the silence.
- `docs/adr/0005-one-action-registry.md` (Decision):
  > **One registry.** Everything that changes a lambing is a named action with checked input

  Note: this page only reads, so ADR 0005 asks nothing of it.

## The factory's choices for a POC

`docs/agents/factory.md`, This project's choices:

- > **Phase `poc`: quick and bold.** Each POC proves its idea end to end at the first farm, as the quickest thing that shows it working. Shortcuts are `Debt:` lines, the first work when a POC moves to a durable stack.
- > **The farm is real.** Pictures come from a real barn with people in it sometimes. Never commit pictures, camera passwords or FTP credentials; tests use generated or clearly labelled sample images.
- > CI stays minimal: at most one workflow, on `pull_request` only, with a `paths` filter, `concurrency` with `cancel-in-progress`, a short `timeout-minutes`, and no e2e or browser jobs.
- > So the PR that creates a POC adds `pocs/<name>/vercel.json` with `"git": { "deploymentEnabled": { "claude/**": false, "agent/**": false } }`

  Note: `pocs/fjosopptakeren/vercel.json` is already on `main` with this content.

`GOAL.md` (How we work now: a POC workshop):

- > No number is made up. Demo data is fine and labelled.

## POC README, verify guide and tests

- `pocs/README.md` (POCs), "Each POC's README starts with":
  > **Verdict**: open, keep or drop, with a date.

  Note: the four opening lines are Idea, Job, Borrows from, Verdict.
- `docs/agents/verify/README.md` (Verifying lammevakt):
  > Each POC has its own file in `features/`: how QA launches it, drives it on a phone viewport with Playwright, and what counts as evidence.
- `docs/agents/verify/README.md` (Evidence):
  > Never use the farm's camera, a real key or production: upload generated sample images to a local receiver.
- Issue #59, Scope:
  > It asks the receiver on the server's side; the receiver itself is not changed. About 360 lines.
- Issue #59, Scope:
  > Playwright with Chromium at an exact version, run by `scripts/check-pocs.sh fjosopptakeren`; one test on a phone viewport that uploads a generated picture by FTP to a local receiver and finds it on the page; and a guide in `docs/agents/verify/features/` for how QA starts and drives the page.
- Issue #59, Scope:
  > No test has been shown red yet: that is this ticket's job.
- Issue #59, Scope:
  > in `receiver.server.ts` the key is `RECEIVER_KEY`, trimmed, sent as a bearer header with a 5-second `AbortSignal` timeout.
- `pocs/fjosopptakeren/README.md` (The receiver), the answers the app must handle:
  > the picture received last; its bytes are at `/cameras/cam-1/pictures/<id>`

  Note: the same table lists `picture: null` (nothing sent yet), 404 unknown picture, 404 unknown camera, 401 and 500.

## Security

- Issue #59, Acceptance criteria:
  > **Quality:** Security: the receiver's key is in nothing sent to the browser, picture and scripts included, and not in the app's log.
- Issue #59, "What the page does not do yet":
  > No farmer meets this: the app is not put online before the access code (#16), which waits for all of #15.

  Note: the missing access code is out of scope by the spec.
- See also "Whole repo" (secrets, pictures) and "The farm is real" above.

## UI: `docs/design/README.md`

Copying and scope:

- Design system:
  > POCs share no code (ADR 0001): copy the tokens and the parts a POC uses into it. Never import from this folder.
- The idea:
  > **Say only what we know.** An old picture looks old. What we don't know is dashed or dotted.
- The idea:
  > **Amber means a limit is passed**: a Nortura limit, or 10 minutes without a picture. Nothing else is amber. There is no red and no green.
- The idea:
  > **Never tell the farmer what to do.** Only the time and the limit.

Words:

- > Screens are in Norwegian bokmål, with the terms in `GLOSSARY.md`.
- > Never «hjelp», «ring», «bør» or «skynd deg» in an alert or a status.
- > Clock: 03:12. Duration: «45 min», «2 t», «2 t 10 min», whole minutes rounded down. Seconds only for the age of the last picture, under one minute, and for the time of a picture. Date: «6. april».
- > At most 90 words on a screen.

Colour:

- > Dark only, because the app is used at night.
- Tokens the page can need: `bg` "The ground of every screen, and `theme-color`"; `edge` "The border of a field, and
  dashed or dotted shapes for the unknown"; `muted` "Second-level text: the limit, the start time"; `text` "Numbers,
  names, body text and the focus ring".
- Values in `docs/design/tokens.css`: `--bg: #111412`, `--edge: #737d74`, `--muted: #aab3aa`, `--text: #eef1ec`,
  `--r-surface: 18px`, `--s-16: 16px`, `--target: 48px`.

Type:

- > The phone's own font, always with `font-variant-numeric: tabular-nums`.
- Sizes: screen title 22 / 600, −0.015em; name 19 / 600, −0.01em; body 17 / 400; facts and captions 15 / 400.

Shape and depth:

- > One column, 16 px side margin, at most 600 px wide.
- > Touch targets are at least 48 px high, and 56 for buttons used in the barn.

Parts:

- **Camera picture** (`lv-shot`, `lv-img`, `lv-old`, `lv-tag`, `lv-fade`):
  > Edge to edge, 16:9, fading into the ground. Never crop it: the ewe may be at the edge.
- Camera picture:
  > Before the first picture, show a dashed frame, never an example picture.
- Number block:
  > The fact is on the left below, the limit on the right in `muted`.
- Tabs:
  > For the merged app only: a POC on its own has no tabs.
- Icons:
  > Icons are 2 px strokes on a 24 px grid, always beside a word.
- `docs/design/components.css:1`:
  > Copy what a POC uses; see README.md.

  Note: the copied parts are at `components.css` `.lv-top` (19), `.lv-h1` (28), `.lv-h2` (35), `.lv-facts` (75),
  `.lv-shot` (201, with `margin-top: -8px` and `background: #000`), `.lv-img` (210) and `:focus-visible` (466).

Motion:

- > Nothing else moves. With reduced motion there is no scaling or fading.

### The spec's match points (issue #59, Design)

- > **M1. Order and frame.** One column, at most 600 px, centred, ground `bg`, 16 px side margin for text. From the top: header (at least 52 px) with `h1` «Fjøset» on the left; the picture across the whole column; 16 px; the number row; 6 px; the facts. No tabs, no timeline, no marks and no placeholder for them.
- **M2**, states (number row / fact / picture): a picture: empty / «Kom 03:12:08» / clear. No picture ever: «Venter på
  det første bildet» / «Kameraet har ikke sendt noe ennå.» / dashed frame. Asking: «Henter siste bilde» / none /
  dashed frame.
- > **M3. Times and sentences.** The number row's sentences are `h2`, 19/600. Times are Norwegian, with seconds after «Kom».
- > **M4. The picture is whole.** A 16:9 box; the picture fits inside it with `object-fit: contain` and `bg` around it, no crop, no `lv-fade`, no rounded corners. Pinch zoom stays on.
- > **M6. Nothing below the number moves.** The number row is at least 50 px high with its text at the bottom, whether it holds a number or a sentence. The dashed frame fills the picture's box with 16 px at each side: 1 px dashed `edge`, 18 px corners, a 56 px barn icon in `muted`.
- > **M13. At 320 px and at 200 % text** nothing is cut and nothing scrolls sideways.
- > **M14. The page is never blank.** The header and the frame are drawn at once with «Henter siste bilde» while the first answer is on its way.
- > **M15. Screen reader.** Alt text: «Siste bilde fra fjøset, 03:12».

## Settled in the spec: not open for review

- > with a picture, the number row stands empty at its 50 px, because the age comes with the next ticket. A newer picture shows after a reload. When the receiver does not answer, the page goes on saying «Henter siste bilde».
- > **Out of scope:** the age, the status in the header and pictures that change by themselves (the second ticket); the 10-minute limit, no answer and «Prøv igjen» (the third); the access code (#16); the timeline; alerts.
- Decision, the direction for the page:
  > Ett blikk: the picture first, the age right under it, with the critic's fixes
- Decision, no fade over the picture:
  > the whole picture is shown, without the design system's fade, because the fade darkens the lowest 28 %, where a lamb can lie.
- > The PR refers to #6, and this ticket's implement run returns "close #6" as a step for a human, because a factory PR closes only its own issue.
