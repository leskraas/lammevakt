# Open questions and decisions

An open question is anything you, or a skill you run, would check with the
user. Settle each in this order: **Probe**, then **Decide**; a **Block** is
not a question.

## The bar

The project's `phase` sets the bar every task builds to and what a mistake
costs. Decide at the risk the phase allows: a choice left open costs a
human's time in every phase. Speed of the run only breaks ties between
options the bar rates the same.

- **`poc`**: the code proves an idea and may be thrown away. Build the
  **quickest** solution that shows the idea working, end to end, in the
  running app. Every shortcut (a hard-coded value, a skipped error state, a
  strained seam, an untested branch) is a **debt**: a line starting `Debt:`
  in your comment, so the move to `build` finds it. Be **bold**: take the bet,
  record it, move on. The `build` bar still holds where the PoC reaches past
  itself: data someone keeps, a secret, an API or service outside the repo.
- **`build`** (default): nobody outside the team relies on it yet; data can be
  reseeded and every API client is ours. Build the **durable** solution, the
  one the team would still choose with a year of hindsight: the restructuring
  the change needs, the migration done properly, the test that pins it, the
  error path users will hit. When the durable option costs more this run,
  name the cost and pay it. **Decide**.
- **`live`**: users and their data are there. The `build` bar, and a mistake
  is an incident: make each change **reversible** (see "Make it two-way"),
  then decide.
- **`maintain`**: users rely on today's behaviour. Build the **surgical**
  solution: the smallest change that fixes the cause, keeps every behaviour no
  criterion names, and that a reviewer trusts at a glance. Be **careful**: pin
  today's behaviour with a test before you change it, and still finish the
  issue.

What the bar asks of each task:

| Task | `poc` | `build` | `live` | `maintain` |
|---|---|---|---|---|
| spec | The happy path the idea must prove, in at most five criteria; error and empty states and qualities only where the demo meets them (`qualities.md`, "The bar"). Plan `design` only when the look is judged, `architecture` only for a one-way door. | Solve the problem properly: the error and empty states users meet, the data that must survive, the cases next to the happy path. | As `build`, plus a criterion for existing users and their data. | The change, plus criteria for the behaviour next to it that must stay. |
| design | One variant, the plainest that shows the idea. | As `design.md` says. | As `build`; a new way to do something users already know is a one-way door. | The existing patterns; a new one is a one-way door. |
| architecture | Settle one-way doors only; a strained seam is a debt. | Name every strained seam with its restructuring, for the build to make. | As `build`, plus the rollout: the flag, the expand and contract steps, their order. | Restructure only where the change can't sit cleanly without it; the rest is a proposal in your comment. |
| implement | A test that drives the happy path end to end, shown red with the happy path broken. | The restructuring the change needs, so the new code reads as if the structure always held it, and a test that fails without each criterion, shown red with that criterion's code broken. | As `build`, behind a flag that is off when users see the change, tested off and on, with a migration both old and new code run against. | The smallest diff; a failing test first for the change and for the behaviour beside it. |
| review | Back to `implement` only for a high or critical finding on the happy path, a secret or a one-way door; the rest are debts. | As `review.md` says. | Also back for a user-visible change without a flag, a migration the old code can't run against, or a broken API client. | Also back for any behaviour change no criterion names. |
| scans | Propose only what blocks the next demo. | As the scan's file says. | As `build`, plus flags older than two weeks and contract steps still waiting. | Propose only what lowers risk or running cost. |

A human sets the phase in `docs/agents/factory.md`; the retro proposes a move
(`retro.md`). After `poc` → `build`, the PoC's debts are the first work:
`/factory --scan architecture` reads the `Debt:` lines and proposes the
hardening.

## 1. Probe

A fact you can observe by running something (how the app behaves, what a
layout looks like, how fast it is, what a library does): settle it with a
script, a test, a look at the code, or a throwaway prototype. Note in your
comment: "Settled by probe: <question>, <what you ran>, <what it showed>".

## 2. Decide

Everything else (a product or preference call, a one-way door, a fact only a
human knows): take the answer you would recommend to a human, by **The bar**,
and return it as a decision. A fact only a human knows becomes a decision on
the assumption you would bet on, saying so. You decide at every autonomy
level; the conductor decides from `autonomy` which decisions wait for a human.

A step only a human can take (a cloud console, DNS, a secret): build what you
can, leave it switched off, and return the step in `human_steps`; `apply`
collects them in one issue.

**Make it two-way.** Before a one-way door becomes a wait, make it reversible
where you can: a user-visible change behind a release flag that is off, a
migration as expand now and contract in a later issue, a new API version
beside the old one. Then it is `two-way`; say how in `reason`.

A decision in `decisions`:

```json
{
  "title": "Drop the legacy column",
  "answer": "drop it in this PR",
  "reason": "nothing reads it since ADR-0012",
  "rejected": "keep it, which costs a second migration later",
  "door": "one-way",
  "locks": "the data in that column",
  "owner": "dev",
  "approved_by": null
}
```

- **`door`**: `one-way` when it is costly to walk back given what relies on it
  today. The candidates: a migration on existing data, a new or changed
  external API, a default users build on, something users see that no
  criterion names, a new dependency or service, a change to an ADR. By phase:

  | Phase | `door` |
  |---|---|
  | `poc` | `two-way` |
  | `build` | `one-way` for a new dependency, a service or an ADR change; `two-way` for the rest |
  | `live` | `one-way` for a new dependency, a service or an ADR change; for the rest `two-way` once made reversible, else `one-way` |
  | `maintain` | `one-way` |

  The conductor also finds migrations, new dependencies, changed ADRs and the
  project's `door-paths` in the diff, and holds the merge for those the phase
  counts.
- **`locks`**: for a one-way door, what it locks in, in a few words.
- **`owner`**: `po` when the answer changes what the product does for
  someone, `dev` when it changes how it is built.
- **`approved_by`**: on a resumed run, the login of the human who approved a
  one-way door in a comment. "Yes" approves every recommendation. When they
  chose another answer, return the decision with their answer and login.

Record only a choice between real alternatives a reviewer would want to see;
a name the glossary fixes, a merge method or a number is no decision. Name
each decision in your comment too.

## Blocked

A block is no question: the run cannot go on whatever anyone decides (an app
that won't start, a missing credential, a tool the environment refuses).
Route around it where you can:

- **`poc`**: a stand-in, written as a debt: a fake for a missing service or
  credential, seed data for a missing source.
- **`build`**: a fake adapter behind a seam; the real setup goes in
  `human_steps`.
- **`live`**, **`maintain`**: stand-ins only in tests; build what you can,
  leave it switched off, put the rest in `human_steps`.

Return `blocked` only when nothing of the issue can be built, with
`questions`: what blocks, what you tried, how a human unblocks it, and your
recommendation.
