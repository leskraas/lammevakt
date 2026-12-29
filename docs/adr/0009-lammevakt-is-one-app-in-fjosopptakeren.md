# Lammevakt is one app, in the folder of Fjøsopptakeren

Status: Accepted · 2026-12-28 (the owner, @leskraas, answered «Ja til planen i sak 201», [#201](https://github.com/leskraas/lammevakt/issues/201)) · narrows ADR 0001

ADR 0001 gives each idea its own app. The farmer needs one: the lamb is found in
the pictures of the one app and its clock runs in the other, and the sketch the
owner approved shows them as one. So `pocs/fjosopptakeren` becomes Lammevakt, with
that name on every screen. It keeps its folder, address, database and receiver.
Fødselsuret moves into it with [#202](https://github.com/leskraas/lammevakt/issues/202),
and until then it is as it was, at its own address, with its own database and code.

New ideas are still tried as ADR 0001 says. One that wins moves in here.

## Considered options

- **A new folder, `pocs/lammevakt`**: a truer name, but every file moves and the
  owner has to set up Vercel, the receiver and the phones again.
- **Two apps that share the look**: two addresses to open at night, and a lamb
  found in one app would have to start a clock in the other.

## Consequences

- The folder's name no longer says what is in it.
- Until #202, `clock.ts` and what an action is stand in both apps.
