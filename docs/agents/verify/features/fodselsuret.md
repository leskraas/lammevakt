# Fødselsuret

`pocs/fodselsuret/`: open the app with the farm's code.

## Sub-features

- The code screen: «Gårdskode», once per phone.
- «Ingen fødsler i gang»: the list, always empty until a lambing can be started.
- «Ingen kontakt.» with «Prøv igjen», when the server can't answer.

## How to get to it

`pnpm --dir pocs/fodselsuret install --frozen-lockfile`, then
`PORT=4120 pnpm --dir pocs/fodselsuret dev`, then `http://127.0.0.1:4120/` and the code `lam-eksempel`.
It is ready when `/` answers 200. Needs no account, key or database.

«Ingen kontakt.»: start it with `FARM_CODE=for-kort`, which is under 10 characters. `/` answers 500, and
`FARM_CODE must be set` stands in the server's output and nowhere else.

To drive the production build instead: `pnpm --dir pocs/fodselsuret build`, then
`FARM_CODE=lam-eksempel HOST=127.0.0.1 PORT=4120 node pocs/fodselsuret/.output/server/index.mjs`.

## Driving it with Playwright

- `getByLabel('Gårdskode')`, button «Åpne»; the count is the `h1`.
- A second phone, or a phone without the code, is a new browser context.
- The list's own request is the GET to `/_serverFn/` right after the right code. Replay it with its headers
  but no cookie, or a made-up one: the answer is the same as for nobody, and differs from the farm's.
- `pocs/fodselsuret/e2e/open.spec.ts` does all of this.

## Gotchas

- Use a phone context (`isMobile`, `hasTouch`, 390 × 844) before calling `tap()`.
- Every address but `/` leads to `/`.
- The session cookie is `Secure` in the production build. Chromium keeps it on `127.0.0.1` over HTTP; other
  clients may not.
- `pnpm check` uses the ports 4112 and 4113.
