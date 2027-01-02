# The app sets the receiver's alarm clock, and leaves it a copy of the lambings under way

Status: Accepted · 2027-01-02 ([#202](https://github.com/leskraas/lammevakt/issues/202), on the owner's yes in [#201](https://github.com/leskraas/lammevakt/issues/201) to timers on the receiver) · builds on ADR 0004, 0010 and 0011

A Nortura limit must be alerted about within a minute, and the app at Vercel has no
clock. «Fjøset» must show the lambing under way, and may not wake the database while it
is open. Only the receiver is always on.

So after every change to a lambing the app gives the receiver one thing: the lambings
under way, as the app wants them shown, and **one time: when it wants to be called
next**. The receiver keeps both on its disk, hands the lambings out with the newest
picture, and at that time calls the app, and again every 30 seconds until the app says
that it is done. The app then does all that is due, from its own database, and sets the
clock anew.

The receiver knows no limit, no person and no alert. Like the list of who is in, this
has a number that only rises, so an old one never undoes a newer one (ADR 0010).

## Considered options

- **A list of alerts on the receiver**: then it must know which ones a new step, «Angre» or «Jeg tar den» calls off.
- **The receiver asks the app every minute whether anything is due**: the database never sleeps.
- **Delayed messages at Vercel**: a service in beta, and one more part that can fail. #13 chose it while the clock had no receiver.

## Consequences

- A call too many does no harm: the app finds nothing due. So everything that must happen by the clock can use it.
- When the receiver can't be told, the page says that the alert is not ready, and the next change or question to the database tries again.
- When the receiver is down, no limit is alerted about (ADR 0004).
- The names of the lambings under way are on the receiver too, readable with its key only.
