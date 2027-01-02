# The receiver keeps watch, and calls the app at named addresses

Status: Accepted · 2026-12-28 (the owner, @leskraas, answered «Ja til planen i sak 201», [#201](https://github.com/leskraas/lammevakt/issues/201)) · builds on ADR 0004 · ADR 0012 and 0013 give it more to watch

Only the receiver is always on, so what must happen by the clock runs there, and it
calls the app. The app has the phones, the key pair for web push and the words. The
receiver sends what has happened, such as a gap, and the app answers yes when every
phone has been told. Until then the receiver asks again, and it remembers on its
disk what has been told, so that a restart repeats nothing.

Its way through the app's door is the key the two already share. That key opens only
the addresses named in the door, with `POST` only, and no phone's access opens them.
The receiver sends it to one address from its settings, over HTTPS, and follows no
redirect.

## Considered options

- **A timer at Vercel**: the free plan runs one once a day.
- **The receiver sends web push itself**: the phones would have to be stored there
  too, and removing a person would be done in one more place.
- **A key of its own for this way**: one more secret for the owner, and whoever has
  the receiver's machine has both.

## Consequences

- When the receiver is down, no alert is sent (ADR 0004).
- An address in the app for the receiver must be named in the door, or it is shut.
