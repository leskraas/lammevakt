# Qualities

What the product must be besides correct: how fast it is, how it fails, who
can use it, what it leaks, what it tells the people who run it. A user meets a
missing quality as surely as a missing feature, yet no acceptance criterion
names it unless someone writes it down. This is that list.

Each quality has its **measure**: a number or an observation someone else can
repeat. A quality without a measure is a wish.

| Quality | Ask | Measure |
|---|---|---|
| **Speed** | Does each screen fetch only what it needs, once? Is data the user just saw reused, on the way back and across screens that share it? Do requests run side by side (no waterfall)? Does the server query once per list, not once per row (no N+1)? | Data requests per navigation, counted in the browser (a return within the cache window: zero); queries per request; bundle size; time until the screen shows its data. |
| **Failure** | What does the user see when a service is slow, down or says no? Does every outbound call have a timeout, and is a retry safe to repeat? Do loading, empty and error states exist where the user can meet them? | The screen with the service stopped or slowed; the call's timeout in the code. |
| **Access** | Can someone use it with the keyboard alone and with a screen reader? Does the text keep its contrast? | axe on each screen QA visits: no `serious` or `critical`; a keyboard-only walk of the flow. |
| **Security** | Does each read and write check who asks and what they own? Does input reach a query, a shell or the page unescaped? Does anything secret reach the client or a log? | The request made as another user, or as nobody; the response and the log. |
| **Insight** | When it fails in production, can someone see what failed, for whom and why, without a debugger? | The log line or trace the failure leaves, read back. |
| **Data** | Does a migration keep every row, run on a production-size table without locking it, and run before and after the code that needs it? | The migration against production-shaped seed data; a migration linter where the project has one. |

## How each task uses it

- **Spec** turns each quality the change touches into an acceptance criterion
  starting **Quality:**, with its measure. A quality the change can't move
  stays unnamed.
- **Implement** builds the measure in where it is cheap: a test that counts
  requests or queries, a timeout beside the call.
- **Review** reads the diff for every quality, named or not: an N+1 or a
  missing timeout is a finding whatever the issue says.
- **QA** measures each **Quality:** criterion, and the **budgets** on every run.
- **The architecture scan** walks the qualities across the whole product.

## Budgets

A **budget** is a quality the project measures on every QA run, with its
limit: data requests per navigation on the main flows, axe findings, console
errors, bundle size. They live in `docs/agents/verify/README.md` under
`## Budgets`, each with its command and limit (`factory-setup`'s
`references/verify.md`). A broken budget fails QA like a failed criterion.
Counts and bytes gate; lab timings are too noisy, so time is a finding, never
a gate.

## The bar

The phase (`questions.md`, "The bar") sets how far a task goes. Under `poc`, a
quality counts when the people judging the demo would meet it: a screen that
reloads on every click counts, a missing trace is a debt. Under `build` and
later, every quality the change touches counts. Security and data hold in
every phase.
