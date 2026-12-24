# Pure software: the camera calls out to us

Status: Accepted · 2026-12-21 (the owner: «jeg ønsker en ren software løsning, ikke at vi må levere en hardware løsning»)

## Context

Barn cameras sit on farm networks behind 4G routers, where the operator's
carrier-grade NAT stops anything connecting in. An edge box in the barn would
solve that, but it is hardware to ship, install and support. Most wired
cameras can send pictures out themselves (FTP on a timer, HTTP or e-mail on
alarm), and Corlan, a UK lambing alarm, works this way with FTP. Foscam's own
cloud API is private and its terms forbid commercial use without written
consent. Analysis: [foscam-fjerntilgang.md](https://github.com/leskraas/personal-wiki/blob/main/docs/ideer/lammevakt/foscam-fjerntilgang.md),
[sky-api-og-push.md](https://github.com/leskraas/personal-wiki/blob/main/docs/ideer/lammevakt/sky-api-og-push.md).

## Decision

- We install nothing on the farm. Lammevakt supports cameras that reach us
  on their own: FTP or FTPS uploads, HTTP or e-mail alarms, or an open cloud
  API from the camera's maker (EZVIZ, Imou, Hikvision), added by demand.
- Every source turns into the same thing for the rest of the system: a
  picture with a camera ID and a time.
- The camera's own motion alarm is only a hint; detection works on the
  pictures.
- No unofficial or reverse-engineered access (such as Foscam's P2P) in the
  product.

## Consequences

- Pictures every 5–15 seconds, not video: enough to see a new lamb or a
  restless ewe, not contractions.
- Cameras with no way out (Tapo without FTP, Ring, Arlo, Blink, battery
  cameras) are not supported.
- Training video comes from the camera's own memory card, collected after
  the season.

## Changed later

- 2026-12-22: no training video from the camera's memory card (the owner,
  @leskraas, in [#49](https://github.com/leskraas/lammevakt/issues/49)). The
  pictures the receiver already stores, with the farmer's marks, are what we
  use to test and improve the detection.
