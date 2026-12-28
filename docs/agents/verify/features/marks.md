# «Lam født nå», «Lam født» and «Måtte hjelpe», and the list «Merkinger»

On «Fjøset», and in the ten minutes, where they mark the picture shown.
`pocs/fjosopptakeren/src/`: `MarkButtons.tsx`, `marks.ts`, `db.server.ts` and `routes/merkinger.tsx`.

## Sub-features

- One tap stores a mark with the camera, the kind, who made it and the time of the tap, by the receiver's clock once it has answered, else by the phone's.
- The strip over the buttons, at once: «Lam født 03:12» with «Lagrer», then with a white tick and «Angre», which go after 9 seconds. A light runs along the edge of the screen for 2.4 seconds. Norwegian time.
- A double tap, or the same button again within 60 seconds, is the same mark, also after a visit to another page. A reload forgets it. The other button makes its own.
- **Not stored**, refused or no answer in 10 seconds: a dashed strip, «Lam født 03:12 er ikke lagret.», never amber, with «Prøv igjen». It names every mark that waits, «Lam født 03:12 og Måtte hjelpe 03:14 er ikke
  lagret.», stays, and follows to the other pages. «Prøv igjen», a new tap or a new mark sends them all, each with its own time, and each is stored once, also when it was stored after all and only the answer was lost.
- «Angre» takes the last stored mark back. It is `aria-busy` while it waits, for at least 600 ms, and more taps on it do nothing. Then the strip goes, nothing moves, and the focus is on the heading.
- «Angre» refused, or no answer in 10 seconds: «Lam født 03:12 er ikke angret.», dashed, with «Prøv igjen» and the focus still on the button. A mark that is already gone counts as taken back.
- From the tap on «Angre» its mark no longer counts: the same button makes a new one, also within 60 seconds, and it stays stored whatever becomes of «Angre».
- Until the script has loaded both buttons are `aria-disabled`, without a surface and with `muted` words.
- The marks never move with the strip, which grows upwards, and nothing on the page ends under it. With the keyboard the strip comes before them, and the tabs after.
- In the [ten minutes](ten-minutes.md) the buttons are «Måtte hjelpe» and «Lam født» with the time of the picture asked for under each, «02:24:15», also while it is on its way or can't be fetched. The mark gets
  exactly that time, to the ms, and the strip has the seconds. It stays when the farmer steps on to another picture.
- There the same button on the same picture is the same mark however long after, also after a reload. Another picture is another mark at once. After «Angre» the same button stores a new mark, with a new `id`,
  so an «Angre» that comes late never takes it. The buttons also look off until there is a picture.
- With `DATABASE_URL` missing or wrong only marking, «Merkinger» and the list of who is in fail, and the app's output says why.
- «Merkinger», from «Natta», opens `/merkinger`: every mark, the newest moment first, under its date in Norway, «Lam født 02:24» with the name of who made it. One from before the names has none.
- It says «Henter merkingene», then the list or «Trykk «Lam født nå» på Fjøset, så kommer merket her.» No answer in 5 seconds: «Får ikke kontakt med Lammevakt.» and «Prøv igjen». Never amber. It asks when it is
  opened, and never again by itself.
- Opened while a mark or an «Angre» is on its way, it waits for that answer first, inside the same 5 seconds, so the list never lacks a mark that can still be stored, or shows one being taken back as if it stays.
  Once the list is there a screen reader hears «Merkingene er hentet». The server gives the database 4 seconds, so the app's output says why.

Not here yet: «Fjern» in the list and a way from a row to its pictures (#151 to #153, #202). A mark that waits is lost when the app is closed or loaded again.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, with `DATABASE_URL=memory`. Never use a real address. Start the app again for an empty database.

## Driving it with Playwright

- `getByRole('button', { name: 'Lam født nå' })`, and the strip, `.lv-foot .lv-slip:not(a)`: a link there is about alerts or the camera. What a screen reader hears is `getByRole('status').last()`, «Lagret: Lam født 03:12».
- In the ten minutes the button is `getByRole('button', { name: 'Lam født' })`, and its full name has the time: «Lam født 02:24:15».
- What was stored is the answer to the POST to `/_serverFn/`: `id`, `camera`, `kind`, `at` and `madeAt`, the last two in ms, as names in `k` and values in `v`.
- Hold or abort the POSTs with `page.route`, and let the GETs go on: those are the page's questions about pictures.
- No answer that was stored all the same: `route.fetch()` without `fulfill`, then tap again. The `id` is the same.
- «Angre» is named «Angre Lam født 03:12». It sends a POST to `/_serverFn/` with the mark's `id`.
- Is a mark still there? Send its save once more with the same address, headers and body, from the page: the same `id` means yes, a new one
  that it was gone. Each time stores the mark again, so do it last.
- More than 60 seconds: move the phone's `Date.now` ahead. The script held back: `page.route('**/assets/*.js')`.
- A wrong database: `DATABASE_URL=postgres://bruker:hemmelig@base.invalid/marks`, then search `$QA_DIR/app-log` for the host and the password.
- Many marks, or old ones: catch one save, and send it again from the page with another kind and `at`, as `mark` in `e2e/merkinger.spec.ts` does.
- The queries: `e2e/merkinger.spec.ts` starts the app with a stand-in for Neon that writes each one to the app's output.
- `e2e/marks.spec.ts` and `e2e/merkinger.spec.ts` do all of this.
- Evidence: the strip on its way, stored, not stored, being taken back and not taken back at 195, 320, 390 and 1440 px, the buttons before the script,
  «Fjøset» and the ten minutes at 844 × 390, the answers to the saves, and «Merkinger» asking, empty, without an answer and with 60 marks.

## Gotchas

- While the buttons are `aria-disabled`, `tap()` waits for them.
- Stop the app with `kill -9` after a mark: on SIGTERM the database in memory keeps the process running for a while.
