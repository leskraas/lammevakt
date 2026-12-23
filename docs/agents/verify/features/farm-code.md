# Fjøset: the farm's code

`pocs/fjosopptakeren/src/`: `start.ts`, `door.server.ts` and `CodePage.server.tsx`.

## Sub-features

- Without the code every page address shows the code page at that same address. A picture, a data call and anything
  that does not ask for HTML get an empty 401, a try of the code there too. Open are the icon and the built files.
- The right code opens the address asked for and lets the phone in for 400 days. A phone let in meanwhile, in another tab, gets
  the address whatever it types.
- «Feil kode. Prøv igjen.», and «Får ikke kontakt. Prøv igjen.», before anything is typed too, when `FARM_CODE` is missing
  or not 10 to 200 characters. Then only the app's output says why.
- «Åpne» stands still through it all.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, and open it in a fresh browser context. The code is
`lam-eksempel`.

## Driving it with Playwright

- `getByLabel('Gårdskode')`, `getByRole('button')` and the message, `getByRole('status')`.
- Skip the page: `context.request.post(url, { form: { code } })` lets the context's pages in.
- The secrets: search every answer, every address and `$QA_DIR/app-log` for the code and `$KEY`.
- `e2e/code.spec.ts` does all of this.
- Evidence: each message at 390 and 1440 px, and the answers without a login.

## Gotchas

- The cookie is `Secure`. Chromium sends it to `127.0.0.1`, but Playwright's `page.request` does not: use `fetch` in the
  page to ask as a phone that is let in.
