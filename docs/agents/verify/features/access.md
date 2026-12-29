# Lammevakt: who gets in

`pocs/fjosopptakeren/src/`: `start.ts`, `door.server.ts`, `access.server.ts`, `ShutPage.server.tsx`, `routes/inn.tsx`, `folk*.tsx`, `slipp-inn.tsx` and
`invitasjon.ts`. On the receiver: `receiver/receiver/access.py` and `invite.py`. Why: ADR 0010.

## Sub-features

- **An invitation**, a link or a QR code, lets one person in with a tap and a name, once and for 24 hours. Opening it, as a message app does, uses
  nothing up. A used or old one says so, with what to do.
- **A PC or a new phone**: «Er du alt med?» on the invitation page shows a QR code and a number. A phone that is in opens the code, sees the same number
  and taps «Slipp inn». A PC that came for `/kamera/pc` goes on to the steps.
- **The Home Screen app on an iPhone** gets in with a yes in the same phone's Safari, from the same network.
- **«Hvem er med»**, from «Gården»: «Inviter noen», «PC eller ny telefon», and «Fjern» with «Angre» for a day. The one removed is out at the next question
  in every tab, sees «Du er ikke med lenger.», and gets no more alerts. The last person can't be removed.
  «Henter hvem som er med» until the list comes, and «Får ikke kontakt med Lammevakt.» with «Prøv igjen» without an answer. The focus stays on the button
  through «Fjern», «Fjerner» and «Angre», and the other rows are dimmed meanwhile.
- **A phone that is in with the farm's code from before** stays in, and is asked only for a name: «Du er alt inne.» When the name can't be stored it can go on with
  «Se fjøset uten navn», for an hour. The pages about who is in ask for the name all the same. Typing the code lets nobody in.
- **A stranger** gets 401 at every address but `/inn`, its four questions, and the files in `public/` and `/assets/`. A page asked for leads to `/inn`.
- **The receiver's two addresses**, `/invitasjon` and `/varsel`, are its alone, also when a phone that is in spells them another way.
- **An answer lost on the way**: «Bli med», «Fortsett», «Slipp inn» and «Nei» can be tapped again, and count once.
- **No contact** with the receiver and the database: a page says so with 503 and nobody is thrown out. One of them is enough.
- **Every phone lost**: `sudo lammevakt-inviter` on the receiver's machine makes a new invitation.

## How to get in for a test

Launch as [newest-picture.md](newest-picture.md) says. The first person's link:

```bash
curl -s -X POST -H "Authorization: Bearer $KEY" "http://127.0.0.1:$APP_PORT/invitasjon"
```

It answers `{"link": "…/inn#…"}`. Open the link in the context, fill in «Hva heter du?» and tap «Bli med». In our own tests `barn.join(context.request, 'Ola')` does it without the page.

A phone from before has the cookie `farmLogin()` in `e2e/barn.ts` makes, and the app needs `FARM_CODE`.

## Driving it

- `e2e/access.spec.ts` does all of this. `e2e/update.spec.ts` runs the app and the receiver from before beside the new ones, updated in either order.
- Two people are two browser contexts. A PC is one with a mouse and 1440 × 900.
- No answer: `pkill -STOP -f "receiver ${QA_DIR:?}"`, and `-CONT` after. No database: `DATABASE_URL=postgres://a:b@127.0.0.1:9/none`.
- Tokens: search `$QA_DIR/app-log` and `$QA_DIR/log` for the invitation (what is after `#`) and the cookie's value. The database has only hashes.
- Evidence: each page at 195, 320, 390 and 1440 px, and the answers without a login. Mask a link or a QR code that still works.

## Gotchas

- The cookie is `Secure`. Chromium sends it to `127.0.0.1`, but Playwright's `page.request` does not: use `fetch` in the page, or say the cookie yourself.
- The receiver keeps a copy of who is in. After a change it hears at once, and an older receiver never has the copy: then the app asks its database.
- At most 20 devices wait for a yes at a time, each for 10 minutes. A test that fills it shuts others out.
- The receiver still answers `/code/right` and `/code/wrong`, for an app from before. Nothing in this app asks them.
- iCloud Private Relay can give Safari and the Home Screen app different networks. Then Safari does not ask, and the QR code on another phone is the way.
