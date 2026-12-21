# Capacity

The factory shares its subscription's five-hour and weekly limits with
everything else that person does. Sized too high, it spends the week's quota
in a day and then stands still.

Bredvid/tavla's first week: fifteen parallel sessions spent a five-hour limit
in 2.5 hours and the weekly limit in 27 hours. A full vertical slice (spec,
design, architecture, build, review, QA) took 1.5–2.5M tokens, design about
0.5M of it.

## Recommend, then let the human pick

1. Ask which subscription the runs bill to (the account the scheduled tasks
   run as; under `tracker: local`, the person's own), and whether that
   person also codes on it.
2. Recommend its row below. Halve `parallel` (at least 1) when the person
   codes on it while the factory runs, unless they start each run by hand and
   wait for it. Say it in one line, such as "parallel: 2, build-parallel: 1,
   scan-every: 10, for a Team premium seat you also code on; higher runs
   faster but reaches the five-hour limit sooner".
3. Write what the human picks. Above their row, warn once with the tavla
   numbers, then write their numbers.

| Subscription | `parallel` | `build-parallel` | `scan-every` | Scheduled task |
|---|---|---|---|---|
| Pro | 1 | 1 | 0 (off) | none: run `/factory` by hand |
| Max 5x | 2 | 1 | 20 | every 3 hours, `/factory-dispatch` |
| Max 20x | 3 | 2 | 10 | every hour, `/factory-dispatch` |
| Team or Enterprise, premium seat | 3 | 2 | 10 | every hour, `/factory-dispatch` |
| API key, billed per token | 4 | 2 | 10 | every hour, `/factory-dispatch` |

The repo can cap `parallel` lower: a dev server on fixed ports, or one dev
stack per machine, allows one QA or design scan at a time (`serial`), and a
machine runs only so many builds at once.

## The other keys

| Key | Recommend | Why |
|---|---|---|
| `wip` | `parallel` (the default); `build-parallel` when the subscription is tight (Max 5x, or the owner codes on it) | Caps issues in flight, so free sessions finish started work and a five-hour window finishes one or two features |
| `budget` | `6000000`; more for a design-heavy product, less without UI | Tokens one issue may spend, PR included, before a human looks; also catches an issue going in circles |
| `usage-reserve` | `30%` when the owner codes on the subscription daily, else the default `10%` | The share of the limits left to the owner (`factory`'s `references/usage.md`) |

## After a week

Read the log issue (`Factory log`; under `tracker: local`, the `local-*`
issue labelled `agent:log`): tokens per issue in the close logs, and how
often runs stopped on a usage limit. Raise `parallel` when nothing stopped
and the queue still had work; lower it when runs stopped. A product without
UI can drop `design` from `scans`.
