# Who gets in: invitations, a PC or a new phone, and «Fjern»

`pocs/fjosopptakeren/src/`: `start.ts`, `door.server.ts`, `access.server.ts`, `access.ts`, and the routes `inn`, `folk`, `folk_.inviter`, `folk_.pc` and
`slipp-inn`. The receiver's copy: `receiver/receiver/access.py`. Why: ADR 0010.

## Sub-features

- **A stranger** gets `401` at every address but `/inn` and its four questions: a page as a small body that leads on to `/inn`, all else empty. `/inn` then says
  «Er du ny? Be om en lenke fra en på gården.», with «Er du alt med?» and «Se en natt». Typing the farm's code lets nobody in.
- **An invitation**, `/inn#<43 characters>`, shows «Ola vil ha deg med i fjøset.», the field «Hva heter du?» and «Bli med». The farm's first link says «Se fjøset
  fra senga.» and has «Se en natt» too. The tap uses the link up; opening it doesn't, also when a message app's preview runs the page. It lasts 24 hours.
  A tap whose answer was lost can be tapped again.
- **A used or old link**: «Lenka virker ikke lenger.»
- **«Hvem er med»**, `/folk`, from «Gården»: a row for each person, «Denne telefonen» on one's own, and «Fjern» on the others. The only one left has none:
  «Den siste som er med, kan ikke fjernes.» «Inviter noen» shows a QR code and «Send lenke i stedet».
- **«Fjern»**: the row says «Er ikke med lenger» with «Angre». Every data call and picture is `401` for that person from the next question on, in every tab and on
  every device, and an open page gives way by itself: «Du er ikke med lenger.» Without an answer from the receiver the row is dashed: «Kari er ikke fjernet ennå.»
  with «Prøv igjen».
- **A PC or a new phone**: «Er du alt med?» on `/inn` shows a QR code. It opens `/slipp-inn#<id>` on the phone that is in: «Slippe inn denne PC-en?», the same
  two-digit number on both, «Slipp inn» and «Nei». The device is then the same person.
- **The iPhone's Home Screen app** shows «Åpne Lammevakt i Safari og si ja der.» with a number and no button. Safari on the same network asks «Står det 42 på
  Hjem-skjermen?».
- **A phone with the farm's code from before**: its data goes on, a page leads to `/inn`: «Du er alt inne.», only a name and «Fortsett». Without `FARM_CODE` that way is shut.
- **Neither the receiver nor the database to ask**: data gets `503`, and a page says «Får ikke kontakt med Lammevakt.» Nobody is thrown out.
- The name «Lammevakt», the barn icon, and opened from the Home Screen it has no browser bars.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says. A link, as the owner's command on the receiver's machine makes it:

```bash
link() { curl -s -X POST -H "Authorization: Bearer $KEY" "http://127.0.0.1:$APP_PORT/invitasjon"; echo; }   # {"link": "http://127.0.0.1:14110/inn#…"}
link
(cd pocs/fjosopptakeren/receiver && uv run --frozen python -m receiver.invite "$QA_DIR/settings.toml" "http://127.0.0.1:$APP_PORT")   # the command itself
```

## Driving it with Playwright

- Each person is a browser context of its own. Skip the page: POST `{name, invitation, key}` to `/inn/bli-med` with an `origin` header, `key` being 32 random
  bytes in base64url, as `join` in `e2e/barn.ts` does.
- A data call as a device: `fetch` with its cookie `lammevakt`, or from its page. The cookie is `Secure`, and Playwright's own `page.request` leaves it out on `127.0.0.1`.
- A phone from the time of the code: set the cookie `fjosopptakeren` to what `farmLogin` in `e2e/barn.ts` makes.
- An older receiver, which knows no `/access`: `oldReceiver` in `e2e/barn.ts`.
- The Home Screen app: `navigator.standalone` true in `addInitScript`, and the same `x-forwarded-for` on both contexts.
- The secrets: search `$QA_DIR/app-log` and `$QA_DIR/log` for `$KEY`, the cookie and what stands after `#` in a link.
- `e2e/access.spec.ts` does all of this. Evidence: each page at 195, 320, 390 and 1440 px, and the status of each address without a login.

## Gotchas

- With `DATABASE_URL=memory` everyone is forgotten when the app stops, while the receiver keeps its list: start it with a new `$QA_DIR` too.
- The app on a real iPhone's Home Screen is only met at the first farm (#1).
