# Usage scan

Learns from how people use the product, and proposes from it
([proposals.md](../references/proposals.md)): features no one uses, flows
people give up, searches that find nothing, actions done the slow way,
errors people keep meeting, tasks that take long. Two sources feed it, and
it keeps them apart in every number:

- **Real use**: the aggregates the project's usage read returns, as
  `docs/agents/verify/README.md`, `## Usage`, says.
- **Synthetic use**: [user tests](user-test.md), agents playing the
  project's personas in a browser.

It reads **patterns, never people**: counts and rates across everyone the
data covers, beside how many that is. The queue starts it every `scan-every`
merges when `scans` lists `usage`; `/factory --scan usage` runs it on
demand.

Read-only on the repo: your writes are evidence and proposals.

## Parts

1. **Host** and 2. **Personas**, as [user-test.md](user-test.md), "Parts",
   says, only when `docs/agents/verify/personas.md` exists.
3. **Scan**: one subagent with every persona's result, following the steps
   below.

## Patterns, never people

These hold in every step, and over anything the project's rules allow:

- **The read is the only source** of real use: the command `## Usage`
  names, which returns aggregates. The database, logs, per-person events
  and exports stay closed to this scan, whatever access the session has.
- **Numbers, never content.** Quote counts, rates and durations. A name, an
  email, an ID tied to a person or free text in the read's output is a leak:
  leave the field out of everything you write, and propose fixing the read
  (step 4).
- **Groups of five or more.** Break nothing down by person, nor by a role or
  team of fewer than five people, and word no finding so one person can be
  recognised ("the one user who ...").
- **Coverage beside every number.** The data covers only the people who
  chose to be recorded. Write "<n> of <m> people" next to each figure. The
  people outside it are outside the data: draw no conclusion about them,
  from their absence or otherwise.
- **The evidence folder holds your tables**, never the read's raw output.

## Steps

0. **Earlier proposals**, as proposals.md says, for `usage-scan`.
1. **Read the sources.**
   - **Real use.** No `## Usage` section: one line, "No usage read
     configured (`docs/agents/verify/README.md`, `## Usage`)". Otherwise run
     its read for the **period**: from the brief's `since`, at least the
     last 14 days, never before recording began; and the same length before
     it, for the trend. A read that fails or returns no events yet: one
     line saying which.
   - **Synthetic use.** No `personas.md`: one line saying so. Otherwise the
     persona results, and from the last comment on the log issue (label
     `agent:log`) carrying `agent:scan kind=usage-scan`, its user test
     table, with `git log --since=<since> --merges --oneline origin/<default>`
     for what merged in between. Then stop the app by the pid in
     `app.json`.

   - **Scenarios.** When the settings carry `scenarios`, each persona also
     plays every scenario whose person matches it, once, as QA's step 7
     says; the scan returns them in `scenarios` and reports the satisfaction
     beside the last scan's. A scenario no merged feature can satisfy yet is
     a proposal.

   Neither source has data: `done`, with those lines as the whole comment.
   Done when each source is read or has its line.
2. **Coverage.** From the read: how many people the period covers and how
   many use the product (`## Usage` says where each comes from), and how
   much of the read is synthetic. Under five people covered, the scan is in
   **few users**: every finding is a hint, and "no one uses X" becomes
   "none of the <n> people covered used X in <days> days". Done when the
   coverage line is written.
3. **Look** for each pattern, real and synthetic in separate columns:
   - **Unused**: features, screens and entry points with no or almost no use
     in the period, weighed against how long each has existed
     (`git log` on its route or component).
   - **Given up**: the funnel steps of the main flows where many leave, with
     the count and the rate at each step.
   - **No hit**: searches and pickers that found nothing, by kind. Many no-hits
     for one kind point at a missing thing, or at a word users reach for
     that the product calls something else: hold the kind against the
     glossary and the personas' **words looked for**.
   - **Slow way**: actions done mostly through a slower entry point while a
     faster one exists, with the share by entry point.
   - **Errors and refusals** users meet often, per hundred sessions, and the
     retries after them.
   - **Slow tasks**: the median and 90th percentile of each timed task; for
     user tests, the wait.
   - **User tests**: each task's outcome, actions against its **par**,
     clicks, wait, dead ends, wrong turns and found the way, against the
     last run, naming the merges in between.

   Done when every pattern has its finding with numbers, or a line saying
   the period shows none.
4. **Choose** at most five proposals, the costliest to users first by the
   phase's bar (`questions.md`, "The bar"), each backed by its numbers:

   ```markdown
   ## Evidence
   Period: <from> to <to> · Coverage: <n> of <m> people · User tests: <runs>

   | Measure | Real | Synthetic |
   |---|---|---|
   | <count, rate or duration> | <value> | <value> |

   ## Problem
   <what users meet, in the glossary's words>

   ## Proposal
   <the change>

   **Strength:** Strong | Hint · **Severity:** high | medium · **Size:** S | M | L
   ```

   Rate `Hint` under few users, or when only synthetic use shows it.
   **Removing a feature or changing a flow people use** is `door` `one-way`,
   so a human decides it: any real use in the period counts as people using
   it. A missing word (an alias, a glossary line), a clearer error, a faster
   screen, or a shortcut made visible can be `two-way`. A leak in the read
   (above) is always proposed, `one-way`, beyond the five.
5. **Report**: the comment below. Its user test table is what the next
   run compares against: keep its columns.

## Result

- **outcome**: `done`; `blocked` only when the read failed and the app
  would not start.
- **proposals**: from step 4.
- **resolved**: from step 0.
- **evidence**: the evidence folder.
- **comment**: the earlier proposals still open; the period and the
  coverage line; one line per source that had nothing; a table of patterns
  (pattern, finding, real, synthetic); the user test table (task, persona,
  outcome, actions / par, clicks, wait, dead ends, wrong turns, found the
  way, against the last run); and which you proposed.
