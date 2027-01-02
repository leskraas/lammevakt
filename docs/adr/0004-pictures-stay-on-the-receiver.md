# Pictures stay on the receiver, and the app asks for them

Status: Accepted · 2026-12-22 (the owner, @leskraas, answered «yes» to the spec of [#1](https://github.com/leskraas/lammevakt/issues/1)) · narrows ADR 0002 · narrowed by ADR 0008 (Claude may see one, with a key and a separate yes) · ADR 0011 says how the receiver calls the app · ADR 0012 has the receiver look at the pictures, and ADR 0013 gives it a copy of the lambings under way

ADR 0002 has the receiver tell the app about each new picture. A call and a
database row per picture would keep Neon awake all day: about 180 compute
hours a month, against 100 on the free plan. So the receiver keeps every
picture and its time on its own disk, and the app asks it over HTTP, with a
shared key, for the newest picture, a period or the numbers. Only marks and
the phones with alerts on go to Neon. The receiver calls the app only when
pictures stop and when they are back.

## Considered options

- **A call to the app per picture** (ADR 0002): outgrows Neon's free plan.
- **Pictures in object storage** (the first text of #1): 30 days is about
  105 GB by the wiki's estimate, against 20 GB free in object storage and
  200 GB of free disk on the machine.

The limits were read on the providers' pages on 2026-12-22.

## Consequences

- When the receiver is down, the app has no pictures to show, and no blind
  alert is sent: nothing else watches for the silence.
- Pictures live on one machine without a backup.
