# Rules digest: PR #46, closes #41

Diff: `git diff origin/main...1ac9d8d83eba95166a8e52d83bf24c5285b538bf` in `/home/user/lammevakt` (do not switch its checkout; read a file at the head with `git show 1ac9d8d83eba95166a8e52d83bf24c5285b538bf:<path>`).

Files: `pocs/fjosopptakeren/receiver/receiver/ftp.py` (+8), `pocs/fjosopptakeren/receiver/tests/test_receiver.py` (+17), `docs/agents/verify/features/receiver.md` (+18).

Quoted lines are verbatim. Open a source only to check a rule you are about to cite. Lines marked "Note" are this digest's, not rules.

## Settings

`docs/agents/factory.md`, the `factory` block: `autonomy: supervised`, `phase: poc`, `check: scripts/check-pocs.sh`, `human-paths: .github/, .claude/, AGENTS.md, CLAUDE.md, GOAL.md, docs/agents/factory.md`. No `design-lint`, no `web-guidance`.

- Note: no UI file in the diff, so no UI reader and no design lint. No guard file or `human-paths` file is touched, no dependency changes.
- Note: `scripts/check-pocs.sh fjosopptakeren` runs `pocs/fjosopptakeren/package.json`'s `check`: `cd receiver && uv run --frozen python -W error::ResourceWarning -m unittest discover -s tests -t .` It is the only check; there is no linter, formatter or type checker configured.

## Spec: issue #41

The issue has no numbered acceptance criteria and cites no ADR. What it asks is in its title, its symptom and its decision.

- Title: "Receiver: after an active-mode upload, the camera's next login stops answering when the old session ends"
- Body: "After a camera account uploads in **active** FTP mode (`PORT`/`EPRT`), logs in again and then ends the old session (`QUIT` or closing the socket), the new session gets no answer to its next command. Passive mode is unaffected, and another account (`cam-2`) still gets answers."
- Steps: "log in as A, `set_pasv(False)`, `STOR a.jpg` (226), log in as B, end A, send `TYPE I` on B."
- Cause, unproven there: "I have not established the cause; a suspect is the old session closing a file descriptor the new one has reused."
- `## Decisions`: "**Where to fix the active-mode fault** (implement): in the receiver's own session class, keeping active mode, because one small override fixes every case, and a camera set to active mode keeps working. Rejected: refuse PORT/EPRT, which stops those cameras; or a patched copy of pyftpdlib, which we would have to maintain. Two-way door."

## Repo rules

`AGENTS.md`, intro:
- "Screens are Norwegian; everything else (code, docs, issues, PRs, commits) is English."

`AGENTS.md`, "Rules for agents":
- "Guard files are `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md` and `docs/agents/factory.md`. Never weaken one to get green, and name every change to one in the PR."
- "Never read `.env*`, never use a production URL or key locally."
- "New dependencies get an exact version."
- "Camera credentials and FTP passwords are secrets: never in code, issues, logs or screenshots. Pictures from the barn are personal data when people are in them; keep them out of the repo."

`docs/agents/factory.md`, "This project's choices":
- "**Phase `poc`: quick and bold.** Each POC proves its idea end to end at the first farm, as the quickest thing that shows it working. Shortcuts are `Debt:` lines, the first work when a POC moves to a durable stack."
- "Never commit pictures, camera passwords or FTP credentials; tests use generated or clearly labelled sample images."

`docs/agents/verify/README.md`, "Evidence":
- "Never use the farm's camera, a real key or production: upload generated sample images to a local receiver."
- Its "Launch" uses "made-up secrets and a free port": accounts `cam-1` and `cam-2`, both with the password `qa-password`, FTP port in `$FTP_PORT`. "Budgets": "None yet."

`docs/agents/domain.md`, "Use the glossary's vocabulary":
- "When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids."

`docs/agents/domain.md`, "Flag ADR conflicts":
- "If your output contradicts an existing ADR, surface it explicitly rather than silently overriding"

`GLOSSARY.md`, the terms the diff is near:
- "**Camera** (_kamera_): the farmer's own camera in the barn."
- "**Picture** (_bilde_): one still from a camera, stored with its camera and time. Pictures are personal data: never in the repo."
- "**FTP receiver** (_FTP-mottaket_): our own program that takes the camera's uploads (ADR 0002). One upload-only account per camera."
- "**Silence** (_stillhet_): no alert. Under job 3 it must mean nothing is happening, never that the system is blind."

## ADRs that bear on the receiver

- `docs/adr/0001-a-poc-workshop-one-app-per-idea.md`, "Decision": "POCs share no engine. Shared code is extracted only when a second POC needs the same thing."
- `docs/adr/0002-stack-and-hosting.md`, "Decision": "**FTP receiver:** our own small program (an FTP library such as `pyftpdlib` or `ftp-srv`, both MIT), one upload-only account per camera, on a free always-on VM (Oracle Cloud "Always Free" first)."
- `docs/adr/0002-stack-and-hosting.md`, "Decision": "Packages get exact versions." (Note: said of the app. The receiver pins `pyftpdlib==2.2.0` in `receiver/pyproject.toml`; the fix overrides a private method of that version.)
- `docs/adr/0002-stack-and-hosting.md`, "Consequences": "each account can only write its own folder, and passwords can be rotated."
- `docs/adr/0003-pure-software-cameras-call-out.md`, "Decision": "Lammevakt supports cameras that reach us on their own: FTP or FTPS uploads, HTTP or e-mail alarms, or an open cloud API"
- `docs/adr/0004-pictures-stay-on-the-receiver.md`: "the receiver keeps every picture and its time on its own disk, and the app asks it over HTTP, with a shared key". "Consequences": "When the receiver is down, the app has no pictures to show, and no blind alert is sent: nothing else watches for the silence."
- Note: ADR 0005 (action registry) is about changes to a lambing and does not reach this diff.

## What the receiver documents about itself

- `pocs/fjosopptakeren/README.md`, "What it does not store": "Each file it does not store leaves one line in the log, which goes to stderr. Only a second upload started in a login while the first is under way leaves none; the camera hears `550`"
- Same section: "The log never holds a password or the app's key."
- `receiver/tests/test_receiver.py`, module docstring: "Drives the real program over FTP and HTTP, as a camera and the app do. The pictures are generated bytes with the parts of a JPEG, never from a barn."
- Note: no doc under `docs/agents/` covers pyftpdlib or another library the diff touches. The repo has no `CODING_STANDARDS.md` and no `docs/agents/review.md`.

## Qualities (Standards reader)

`qualities.md` (`bredvid-factory/skills/factory/references/`). "**Review** reads the diff for every quality, named or not: an N+1 or a missing timeout is a finding whatever the issue says."

| Quality | Ask (verbatim, shortened to whole questions) |
|---|---|
| Speed | "Does each screen fetch only what it needs, once?" "Do requests run side by side (no waterfall)?" |
| Failure | "What does the user see when a service is slow, down or says no? Does every outbound call have a timeout, and is a retry safe to repeat?" |
| Access | "Can someone use it with the keyboard alone and with a screen reader?" (Note: no screen in this diff.) |
| Security | "Does each read and write check who asks and what they own? Does input reach a query, a shell or the page unescaped? Does anything secret reach the client or a log?" |
| Insight | "When it fails in production, can someone see what failed, for whom and why, without a debugger?" |
| Data | "Does a migration keep every row, run on a production-size table without locking it, and run before and after the code that needs it?" (Note: no migration in this diff.) |

"The bar": "Under `poc`, a quality counts when the people judging the demo would meet it: a screen that reloads on every click counts, a missing trace is a debt." "Security and data hold in every phase."

## The bar for this phase

`questions.md` (same folder), "The bar", `poc`:
- "Build the **quickest** solution that shows the idea working, end to end, in the running app. Every shortcut (a hard-coded value, a skipped error state, a strained seam, an untested branch) is a **debt**"
- "The `build` bar still holds where the PoC reaches past itself: data someone keeps, a secret, an API or service outside the repo."
- Implement: "A test that drives the happy path end to end, shown red with the happy path broken."
- Review: "Back to `implement` only for a high or critical finding on the happy path, a secret or a one-way door; the rest are debts."

Report each finding at its true severity whatever the phase; the bar decides the route, not whether you report.
