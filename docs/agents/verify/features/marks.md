# «Måtte hjelpe» and «Lam født nå», and the list «Merkinger»

On «Fjøset», and in the ten minutes, where they mark the picture shown.
`pocs/fjosopptakeren/src/`: `marks.ts`, `MarkButtons.tsx`, `parts.tsx` (`Slip`, `Marks`), `db.server.ts` and `routes/merkinger.tsx`.

## Sub-features

- One tap stores a mark with the camera, the kind and the time of the tap, by the receiver's clock once it has answered, else by the phone's.
- The strip over the buttons, at once: «Lam født 03:12» with «Lagrer», then a check and «Angre» in the same places. It goes after 9 seconds. The
  words, the buttons and the tabs stand still all the time.
- A double tap, or the same button again within 60 seconds, is the same mark, also after a visit to «Natta»: while it is on its way the
  new tap waits for the same answer. A reload forgets it. The other button makes its own.
- **A mark that waits.** Refused, or no answer in 10 seconds: «Lam født 03:12 er ikke lagret.», dashed, never amber, with «Prøv igjen». It stays, and follows the
  farmer to every page with a tab bar. More than one are named together: «Måtte hjelpe 03:10 og Lam født 03:12 er ikke lagret.» One tap on «Prøv igjen», or a new mark, sends
  them all, each with the time of its own tap. If one was stored after all, the answer is the mark that is there.
- Without contact on «Fjøset» there is one «Prøv igjen»: it sends the marks and asks for the picture.
- «Angre» takes back the mark just tapped, and is named after it («Angre Lam født 03:12»). It is `aria-busy` and dimmed while it waits, for at least 600 ms, and more taps
  on it do nothing. Then the strip goes, nothing moves, and the focus is on the page's heading.
- «Angre» refused, or no answer in 10 seconds: «Lam født 03:12 er ikke angret.», dashed, with «Prøv igjen» and the focus
  still on the button. A mark that is already gone counts as taken back.
- From the tap on «Angre» its mark no longer counts: the same button makes a new one, also within 60 seconds.
- Until the script has loaded both buttons are `aria-disabled` and look off.
- In the [ten minutes](ten-minutes.md) the buttons are «Måtte hjelpe» and «Lam født», with the time of the picture asked for
  under each, «02:24:15», also while it is on its way or can't be fetched. The mark gets exactly that time, to the ms, and the strip has the seconds.
  It stays when the farmer steps on to another picture.
- There the same button on the same picture is the same mark however long after, also after a reload. Another picture is another mark at once.
- There the same button on the same picture after the tap on «Angre» stores a new mark at once, with a new `id`, so an «Angre» that comes late never takes it.
- There the buttons also look off until there is a picture.
- On a phone on its side the buttons and the strip are at the bottom of the right column.
- With `DATABASE_URL` missing or wrong only marking, «Merkinger» and what asks who somebody is fail, and the app's output says why.
- «Merkinger» (`/merkinger`, from the end of «Natta»): every mark, the newest moment first, under its date in Norway, «Lam født 02:24» and who made it.
  It says «Henter merkingene», then the list, or «Trykk «Lam født nå» på Fjøset, så kommer merket her.» No answer in 5 seconds:
  «Får ikke kontakt med Lammevakt.» and «Prøv igjen». It asks when it is opened, and never again by itself.
- Opened while a mark or an «Angre» is on its way, it waits for that answer first, inside the same 5 seconds, so it never lists what is being taken back or
  leaves out what is being stored. A screen reader hears «Merkingene er hentet». The server gives the database 4 seconds, so the app's output says why.

Debts: a mark that waits is lost when the app is closed or loaded again. The list has no «Fjern», no seconds for two marks of the same kind in the same minute, and no
way from a row to its pictures (#19).

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, with `DATABASE_URL=memory`. Never use a real address. Start the app again for an empty database.

## Driving it with Playwright

- `getByRole('button', { name: 'Lam født nå' })`, and in the ten minutes `{ name: 'Lam født' }`: its full name has the time, «Lam født 02:24:15».
- The strip is `.lv-slip`, dashed with `.lv-failed`. What a screen reader hears is `getByRole('status').last()`: «Lagrer: …», «Lagret: …», «Ikke lagret: …», «Ikke angret: …».
- What was stored is the answer to the POST to `/_serverFn/`: `id`, `camera`, `kind`, `at` and `madeAt`, the last two in ms, as names in `k` and values in `v`.
- Hold or abort the POSTs with `page.route`, and let the GETs go on: those are the page's questions about pictures.
- No answer that was stored all the same: `route.fetch()` without `fulfill`, then tap «Prøv igjen». The `id` is the same.
- Is a mark still there? Send its save once more with the same address, headers and body, from the page: the same `id` means yes, a new one
  that it was gone. Each time stores the mark again, so do it last.
- More than 60 seconds: move the phone's `Date.now` ahead. The script held back: `page.route('**/assets/*.js')`.
- A wrong database: `DATABASE_URL=postgres://bruker:hemmelig@base.invalid/marks`, then search `$QA_DIR/app-log` for the host and the password.
- Many marks, or old ones: catch one save, and send it again from the page with another kind and `at`, as `mark` in `e2e/merkinger.spec.ts` does.
- The queries: `e2e/merkinger.spec.ts` starts the app with a stand-in for Neon that writes each one to the app's output.
- `e2e/marks.spec.ts`, `e2e/waiting.spec.ts` and `e2e/merkinger.spec.ts` do all of this.
- Evidence: the strip on its way, stored, waiting with one and two marks, and not taken back at 195, 320, 390 and 1440 px and at 844 × 390, the buttons before the script,
  a mark that waits on another page, the answers to the saves, and «Merkinger» asking, empty, without an answer and with 60 marks.

## Gotchas

- While the buttons are `aria-disabled`, `tap()` waits for them.
- Stop the app with `kill -9` after a mark: on SIGTERM the database in memory keeps the process running for a while.
