# Fjøset: the farm's code

`pocs/fjosopptakeren/src/`: `start.ts`, `door.server.ts`, `CodePage.server.tsx` and `code-page.js`. The count: `receiver/receiver/tries.py`.

## Sub-features

- Without the code every page address shows the code page at that same address. A picture, a data call and anything
  that does not ask for HTML get an empty 401, a try of the code there too. Open are the icons, the manifest, `sw.js` and the built files.
- The right code opens the address asked for, with the focus on its `h1`, and lets the phone in for 400 days. A phone let in
  meanwhile, in another tab, gets the address whatever it types.
- A try is answered without the page loading again: «Prøver» for at least 600 ms, and a second tap sends nothing. What was
  typed stays. An empty field gets the focus, and nothing is sent.
- «Feil kode. Prøv igjen.», with the focus in the field.
- «For mange forsøk. Prøv igjen etter 03:23.» from the tenth wrong code within 10 minutes, one count for the whole farm. Until
  then the right code is refused too. A phone already let in goes on as before.
- «Får ikke kontakt. Prøv igjen.» within 7 seconds, when the receiver or the app does not answer, and before anything is typed
  too when `FARM_CODE` is missing or not 10 to 200 characters, or `RECEIVER_KEY` is missing. Then only the app's output says why.
- «Koden er byttet. Skriv den nye.», without an icon and with the focus on the `h1`, for a phone with a login that no longer fits. An open
  page gives way to it at its next question, at the same address: «Fjøset» within 6 seconds, «Natta» and «Tall for 7 dager» when the
  phone is taken up again. Until then they keep what they show. «Merkinger» asks only when it is opened, so an open one keeps its list
  until it is left or loaded again. A refused page is empty until the code page comes, also on a
  slow line. The old code is then «Feil kode».
- For the home screen, on the code page and the pages behind it: the name «Fjøset», the barn icon, opens at `/` without browser bars.
- Without the script the form still works, but the field is empty after a try.
- A login made from the code alone, without the receiver's key, opens nothing. A new code or a new key logs every phone out.
- «Åpne» stands still through it all.

## How to get to it

Launch as [newest-picture.md](newest-picture.md) says, and open it in a fresh browser context. The code is
`lam-eksempel`.

## Driving it with Playwright

- `getByLabel('Gårdskode')`, `getByRole('button')` and the message, `getByRole('status')`.
- Skip the page: `context.request.post(url, { form: { code } })` lets the context's pages in.
- 10 wrong codes: the same `post` nine times with a wrong code, in a context of its own, then one on the page. Start the
  receiver again to forget the count. The wait itself, without waiting: `setClock` in `e2e/barn.ts`.
- Another code while a page is open: `kill $APP`, then the launch line for the app again with another `FARM_CODE`. The receiver
  keeps running. `changeCode` in `e2e/barn.ts` does the same.
- The status bar of the home-screen app: `Emulation.setSafeAreaInsetsOverride` over CDP, with 59 at the top.
- The home screen: `/manifest.webmanifest`, the `link` and `meta` tags in the head, and `Page.getAppManifest` over CDP.
- No answer: `pkill -STOP -f "receiver ${QA_DIR:?}"`, and `-CONT` after. A phone without a connection: `context.setOffline(true)`.
- The secrets: search every answer, every address and `$QA_DIR/app-log` for the code and `$KEY`.
- `e2e/code.spec.ts` does all of this.
- Evidence: each message at 390 and 1440 px, the refusal at 320, 195 and 844 × 390 too, and the answers without a login.

## Gotchas

- The cookie is `Secure`. Chromium sends it to `127.0.0.1`, but Playwright's `page.request` does not: use `fetch` in the
  page to ask as a phone that is let in.
- The count is the farm's, not the phone's: a test that uses it up shuts out every new context.
- A login made up by hand, or kept from before a new receiver key, says «Koden er byttet» too: the app can't tell them apart.
- The home-screen app on a real iPhone, and its login there, are only met at the first farm (#1).
- While it says «Prøver» the button is `aria-disabled`, and `tap()` waits for it: use `dispatchEvent('click')` for a second tap.
