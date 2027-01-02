# The receiver looks for lambs, keeps every answer, and never costs more than the day's limit

Status: Accepted · 2027-01-02 (the owner, @leskraas, answered «yes» to the spec of [#202](https://github.com/leskraas/lammevakt/issues/202), on the plan in [#201](https://github.com/leskraas/lammevakt/issues/201)) · builds on ADR 0004 and 0011 · adds to ADR 0008

Somebody has to look at the pictures about once a minute, day and night. Only the
receiver is always on and has them (ADR 0004). So it asks the model itself, and keeps
each answer on its disk, without the picture. It calls the app only when it has
found a lamb, can't look, or can look again. An hour without a lamb wakes no database.

**The receiver says what it saw; the app says what that means.** Which lambing a lamb
belongs to, whether anybody is alerted, and the words, are the app's, so the rules
about lambings stay in one place (ADR 0005).

**Both yeses are needed here too** (ADR 0008): a key of its own, and `sees_barn =
"yes"`, which the owner writes when he and the farmer have said yes. As delivered
neither is there, and nothing is sent.

**The limit is kept before the question, not after.** The highest price of a question
is written down first, and the question is not asked when that would pass the limit.
The real price takes its place when the answer comes. A try without an answer keeps
the highest, and nothing tries again by itself behind our back.

## Considered options

- **The app asks on a timer**: the free hosting runs one once a day (ADR 0011).
- **The receiver starts the lambing and knows the limits**: the same rules in Python and TypeScript.
- **Only the spending limit at the provider**: it stops the looking without saying why.

## Consequences

- Words, prices and the form of the answer stand once, in the receiver, and the
  picture test in `pocs/nytt-lam` reads them from there. What the barn asks is then what the test judges.
- The day ends at midnight, Norwegian time. With answers as dear as they can be the
  limit is reached after about ten hours, and then nobody looks until midnight.
- The answers make it possible to try other rules on what was really seen.
