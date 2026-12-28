# «Lam født nå», «Lam født» and «Måtte hjelpe», and the list «Merkinger»

On «Fjøset», and in the ten minutes, where they mark the picture shown.
`pocs/fjosopptakeren/src/`: `MarkButtons.tsx`, `marks.ts`, `db.server.ts` and `routes/merkinger.tsx`.

## Sub-features

- One tap stores a mark with the camera, the kind and the time of the tap, by the receiver's clock once it has answered, else by the phone's.
- The bar over the buttons, at once: «Lam født 03:12» with «Lagrer», then with a check named «Lagret», the words in the same place and «Angre» where «Lagrer» stood. It stays
  until the next mark or until the page is left. Norwegian time.
- A double tap, or the same button again within 60 seconds, is the same mark, also after a visit to «Natta»: while it is on its way the
  new tap waits for the same answer. A reload forgets it. The other button makes its own.
- Refused, or no answer in 10 seconds: «Lam født 03:12 er ikke lagret.», dashed, never amber. The same button within 60 seconds of
  the first tap sends the same mark, with its first time. If it was stored after all, the answer is the mark that is there.
- «Angre» takes the stored mark back. The button has the `control` tone and `aria-busy` while it waits, for at least 600 ms, and more taps
  on it do nothing, so a double tap never reaches the link behind. Then the bar goes, nothing moves, and the focus is on the heading «Fjøset».
- «Angre» refused, or no answer in 10 seconds: «Lam født 03:12 er ikke angret.», dashed, without the check, with «Prøv igjen» and the focus
  still on the button. A mark that is already gone counts as taken back.
- From the tap on «Angre» its mark no longer counts: the same button makes a new one, also within 60 seconds. An «Angre» that then fails
  takes the bar from the new mark, which stays stored.
- Until the script has loaded both buttons are `aria-disabled`, without a surface and with `muted` words.
- The page keeps 168 px free at its end, 200 under 320 px and 224 under 220 px. No button moves with the bar. The two are last in the tab order, after the button in the bar.
- In the [ten minutes](ten-minutes.md) the buttons are «Måtte hjelpe» and «Lam født», without icons, with the time of the picture asked for
  under each, «02:24:15», also while it is on its way or can't be fetched. The mark gets exactly that time, to the ms, and the bar has the seconds:
  «Lam født 02:24:15». The bar stays when the farmer steps on to another picture.
- There the same button on the same picture is the same mark however long after, also after a reload. Another picture is another mark at once.
- There «Angre» works as on «Fjøset», and the focus goes to the heading, the picture's time. The same button on the same picture from the
  tap on «Angre» stores a new mark at once, with a new `id`, so an «Angre» that comes late never takes it. When that «Angre» fails, the bar stays
  with the new mark: the old one is gone all the same.
- There the buttons also look off until there is a picture: until the list is here when opened by the address, and in ten minutes without pictures.
- On a phone on its side (at most 500 px high and at least 560 wide) both pages have the buttons at the bottom of the 264 px column on the right,
  8 px above and below and without icons, and the bar over the foot of the picture, 8 px from the edge. The page keeps 72 px free at its end.
- With `DATABASE_URL` missing or wrong only marking and «Merkinger» fail, and the app's output says why.
- «Merkinger», beside «Se natta» on «Fjøset», opens `/merkinger`: every mark, the newest moment first, under its date in Norway, each row
  64 px high with its icon and «Lam født 02:24».
- It says «Henter merkingene», then the list or «Ingen merkinger ennå» with where they come from. No answer in 5 seconds:
  «Får ikke kontakt med Lammevakt» and «Prøv igjen». Never amber. It asks when it is opened, and never again by itself.
- Opened while a mark is on its way, it waits for that answer first, inside the same 5 seconds, so it never says «Ingen merkinger ennå» while the mark can still be stored.
  An «Angre» on its way is waited for in the same way, so a mark being taken back is never listed as if it stays. One that did not get through is listed: it is still stored.
  Once the list is there a screen reader hears «Merkingene er hentet». The server gives the database 4 seconds, so the app's output says why.

Not here yet: «Prøv igjen» for a mark that is not stored, «Fjern» in the list, seconds for two marks of the same kind in the same minute, and a way
from a row to its pictures (#19). The bar tells about one mark: one that is not stored takes it, and a new tap takes it back. So a mark that is not
taken back leaves the bar, and is still stored, when another then fails to be stored (#149), or when the page is left before the answer (#151):
then only «Merkinger» shows it. A reload while «Angre» is on its way forgets that it was tapped: the same button on the same picture then says «Lagret»
about the old mark, which that «Angre» still takes. A mark that fails to be stored after the page is left is told about nowhere, and «Merkinger» lists what is
stored without it, or says «Ingen merkinger ennå» (#151).

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, with `DATABASE_URL=memory`. Never use a real address. Start the app again for an empty database.

## Driving it with Playwright

- `getByRole('button', { name: 'Lam født nå' })`, and the bar, `getByRole('status').last()`.
- In the ten minutes the button is `getByRole('button', { name: 'Lam født' })`, and its full name has the time: «Lam født 02:24:15».
- What was stored is the answer to the POST to `/_serverFn/`: `id`, `camera`, `kind`, `at` and `madeAt`, the last two in ms, as names in `k` and values in `v`.
- Hold or abort the POSTs with `page.route`, and let the GETs go on: those are the page's questions about pictures.
- No answer that was stored all the same: `route.fetch()` without `fulfill`, then tap again. The `id` is the same.
- `getByRole('status').last().getByRole('button')` is «Angre» or «Prøv igjen». Both send a POST to `/_serverFn/` with the mark's `id`.
- Is a mark still there? Send its save once more with the same address, headers and body, from the page: the same `id` means yes, a new one
  that it was gone. Each time stores the mark again, so do it last.
- More than 60 seconds: move the phone's `Date.now` ahead. The script held back: `page.route('**/assets/*.js')`.
- A wrong database: `DATABASE_URL=postgres://bruker:hemmelig@base.invalid/marks`, then search `$QA_DIR/app-log` for the host and the password.
- Many marks, or old ones: catch one save, and send it again from the page with another kind and `at`, as `mark` in `e2e/merkinger.spec.ts` does.
- The queries: `e2e/merkinger.spec.ts` starts the app with a stand-in for Neon that writes each one to the app's output.
- `e2e/marks.spec.ts` and `e2e/merkinger.spec.ts` do all of this.
- Evidence: the bar on its way, stored, not stored, being taken back and not taken back at 195, 320, 390 and 1440 px, the buttons before the script,
  «Fjøset» and the ten minutes at 844 × 390, the answers to the saves, and «Merkinger» asking, empty, without an answer and with 60 marks.

## Gotchas

- While the buttons are `aria-disabled`, `tap()` waits for them.
- Stop the app with `kill -9` after a mark: on SIGTERM the database in memory keeps the process running for a while.
