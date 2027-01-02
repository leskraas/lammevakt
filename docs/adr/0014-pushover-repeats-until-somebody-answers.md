# The emergency alert is Pushover's, repeated until somebody answers

Status: Accepted · 2027-01-02 (the owner, @leskraas, answered «yes» to the spec of [#202](https://github.com/leskraas/lammevakt/issues/202), which keeps the choice made in [#13](https://github.com/leskraas/lammevakt/issues/13)) · narrows ADR 0002

Web push makes a sound once, and we found no way for it past a phone on silent. ADR
0002 planned a phone call for the night. We use Pushover's emergency priority before
that: one call to its API rings every minute, for up to 50 minutes, until somebody
confirms it, and its iPhone app has Apple's leave to sound through silent mode. It
costs about 5 dollars once for each kind of phone.

It rings one recipient the owner sets up, a person or a group. A confirmation there
counts as «Jeg tar den». Without the owner's two settings in the app it is off, and
«Varsler» says so. Web push goes out beside it, never instead of it.

## Considered options

- **The phone call**: a price for each call, a phone service, and more to build. It stays the fallback if Pushover doesn't wake the farmer.
- **Pushover calling us back when it is confirmed**: an address open to anyone, and its call carries no signature. We ask instead, every 15 seconds while it rings.

## Consequences

- Pushover sees the words of the alert: the name of the lambing, the times and the limit. Never a picture.
- Each alert must be called off when a step, «Jeg tar den» or «Ferdig» comes. One that could not be called off is tried again, or the phone goes on ringing for nothing.
- Not tried yet: whether it wakes an iPhone in sleep mode.
