# One farm code opens every app, and every address is shut by default

Status: Accepted · 2026-12-23 ([#16](https://github.com/leskraas/lammevakt/issues/16): the «Factory lammevakt» chat answered «yes» on the owner's behalf; the owner did not type it) · replaced by ADR 0010 for Lammevakt, and holds for Fødselsuret until #202

Pictures from the barn are personal data when people are in them, and the farm
has one farmer and no accounts. So a phone gets into a POC's app with one code
for the whole farm, `FARM_CODE`, typed once. The owner enters the same code in
every app's settings, and a new one logs every phone out. In Fjøsopptakeren one
check stands in front of every address, so what is added later is shut without
anyone thinking of it.

## Considered options

- **A code for each app**: two codes under one name would give «Feil kode» for a
  code that is right in the other app.
- **User accounts**: out of scope in #16.

## Consequences

- Nobody can tell which person acted, only that the farm did (ADR 0005).
- One phone can't be shut out alone: the code is changed for all.
- The same code in two apps means that both are changed together.
- The code is as safe as the weakest app. Fødselsuret does not limit tries, so
  the code itself must be hard to guess.
