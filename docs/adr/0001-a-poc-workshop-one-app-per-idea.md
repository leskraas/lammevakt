# A POC workshop: one small app per idea

Status: Accepted · 2026-12-21 (the owner, from the M8 recipe) · narrowed by ADR 0009 (Fjøsopptakeren and Fødselsuret become one app)

## Context

Nobody has shipped a tested video system for lambing in sheep, and no open
dataset of lambing video exists. We do not yet know which signal works on the
cameras farmers already own, or what the farmer trusts enough to stop
checking the camera at night. M8 and Bredvid/tavla found a direction fastest
by building small apps that each borrow a known pattern and are judged by use.

## Decision

- Each idea is its own app in `pocs/<name>/`, built in `phase: poc` and
  judged by use at the first farm.
- POCs share no engine. Shared code is extracted only when a second POC
  needs the same thing.
- Each POC starts from a named reference product or pattern (Corlan's FTP
  pictures, a contraction timer).
- One POC is in flight at a time; the next waits for the verdict on the last.
- A winning POC moves to a durable stack.

## Consequences

- Duplicate code across POCs is expected and cheap to delete.
- The factory runs supervised (`docs/agents/factory.md`).
- Lambing happens once a year (April–May in Norway), so a POC that needs
  real lambings must be at the farm before 1 April.

## Changed later

- 2026-12-22: `fjosopptakeren` (#1) and `fodselsuret` (#4) may be in flight
  together. They share no code or data, the timer needs no pictures from the
  barn, and both must be at the farm before lambing starts around 1 April
  2027. Every other POC still waits for a verdict; `nytt-lam` (#3) also needs
  pictures from `fjosopptakeren`.
- 2026-12-23: an offline picture test in `pocs/nytt-lam/picture-test/` (#48)
  runs before `nytt-lam` (#3) may start, at the owner's request: it asks
  whether a model sees lambs at all, on pictures we can already get. #3 itself,
  with its camera and alerts, still waits.
