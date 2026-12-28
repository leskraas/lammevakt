# Each person has their own access, checked on the receiver first

Status: Accepted · 2026-12-28 (the owner, @leskraas, said yes to it with the sketch of [#182](https://github.com/leskraas/lammevakt/issues/182), and «Ja til planen i sak 201», [#201](https://github.com/leskraas/lammevakt/issues/201)) · replaces ADR 0006 for Lammevakt · narrows ADR 0005

One code for the whole farm can't shut one person out. So each person gets in by
an invitation, and each of their phones and PCs has an access of its own: a random
token in a cookie, of which we store only the SHA-256 hash. An invitation works
once, for 24 hours, and its token stands after `#`, where no server or preview
sees it. A PC or a new phone gets in with a yes from a phone that is in, as the
same person.

**One door stands in front of every address**, as before, so what is added later
is shut. The app's database is the source of who is in. The receiver keeps a copy
of the hashes, because «Fjøset» asks every 5 seconds and the database must sleep
(ADR 0004). The door asks the receiver first:

- The receiver says yes: in.
- It says no, has no list, doesn't answer, or is too old to be asked: the database decides.

A removal is done only when both have it. The whole list goes to the receiver each
time, with a number that only rises, so an old list can never undo a newer one.

## Considered options

- **Only the database**: awake all day, past Neon's free plan.
- **Only the receiver**: when it is down, nobody gets in to the marks or, later, the clock.
- **A signed login that needs no question**: it can't be taken back at the next request.
- **Accounts with e-mail or phone number**: a service more, and more asked of the farmer.

## Consequences

- An action's actor is a person, where ADR 0005 has the farm. Marks and steps from before have none.
- Each request the door judges costs one more question to the receiver.
- A phone with the farm's code stays in until it has a name, for as long as
  `FARM_CODE` is set. Typing the code lets nobody in. Until the owner takes the setting
  out, a phone that never gave a name can't be shut out alone.
- Fødselsuret keeps ADR 0006 until #202.
- With every phone lost, the owner makes an invitation on the receiver's machine
  (ADR 0011). Whoever has that machine already has the key to every picture.
