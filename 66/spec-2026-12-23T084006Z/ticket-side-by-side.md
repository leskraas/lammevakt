## Problem

The owner must choose a model, a wording and one or several pictures per question from many saved runs of the picture test. Today each run has its own report, and the numbers have to be copied out by hand to see which run did best.

This is the last ticket cut from #48. It was criterion 4 of #66 and was moved out to keep that PR smaller.

## Acceptance criteria

- [ ] One command takes two or more saved runs and prints one table with a row per run: model, wording, pictures per question, lambs found, false alarms per night, posture, pawing (seen, and claimed where there was none), cost per season, and passed, failed or not judged. Each number is the same as in that run's own report.
- [ ] A run with another answer file or part, or one saved before runs could be compared, is refused with a message that names the run and says why, and no table is printed.
- [ ] Two of the runs that differ only in wording still get the count of flips from #66 below the table, with the same numbers as before.
- [ ] **Quality:** the command asks nothing and costs nothing: it runs without network and without a key, and its tests do too.

## Scope

`picture_test.compare` in `pocs/nytt-lam/picture-test/` takes any number of runs and prints the table above the flips. The README and the verify guide say so.

It was built and tested during #66, so start from [the patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/66/implement-2026-12-23T083549Z/side-by-side.patch). It applies on 1121ce5; check it again on `main` after #66 has merged. About 180 lines changed (113 added, 67 removed).

**Out of scope:** the real run and choosing the model (an issue of their own, once the owner has a key); a file or a page with the table; sorting or picking a winner.

<details><summary>Original input</summary>

Criterion 4 of #66, as it was:

> One command puts saved runs side by side in one table: model, wording, pictures per question, lambs found, false alarms per night, posture, pawing, cost per season, and passed or not. It asks nothing and costs nothing.

</details>

Part of #48
Blocked by #66
