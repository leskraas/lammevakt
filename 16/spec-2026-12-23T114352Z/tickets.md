# 1. Fjøsopptakeren: the farm's code 1: only a phone with the farm's code gets in

Waits for: nothing

## Problem

Pictures from the barn are personal data when people are in them. Today whoever has the page's address sees them, so the page can't be put on the internet, and the farmer can't use it.

This is the first of three tickets cut from #16. After it only a phone with the farm's code gets in. The page still can't go online: nothing limits how many codes a stranger may try until ticket 2.

## Acceptance criteria

- [ ] Without the farm's code («gårdskode»), every address shows only the code page, at that same address: `/`, one with parameters, and one that does not exist.
- [ ] The right code, also with spaces around it, opens the page that was asked for. The phone is still let in after the browser has been closed, and its login lasts more than 90 days.
- [ ] A wrong code says «Feil kode. Prøv igjen.» and lets nobody in. «Åpne» does not move.
- [ ] **Quality:** Security: without the login, the address of a picture and of a data call answers 401 with nothing in it. A picture's answer says `no-store`, so the phone keeps none. Neither the code nor the receiver's key is in any answer, any address or the log.
- [ ] **Quality:** Failure: with `FARM_CODE` missing or shorter than 10 characters nobody gets in, the page says «Får ikke kontakt. Prøv igjen.», and the log says which setting is wrong, without its value.

## Scope

One check on the server in front of every address in `pocs/fjosopptakeren/`, the code page, and the login.

- **The code page has no script yet.** It is plain HTML from the server and a form that posts, so a try loads the page again, and what was typed is gone. Ticket 2 adds the script. Nothing of the app is sent to a phone that is not let in.
- The app compares the code by itself. The receiver is not asked until ticket 2, and is not changed here.
- A login made from an old code gets the ordinary code page. «Koden er byttet» comes in ticket 3.
- `src/start.ts` turns off TanStack Start's own cross-site check for data calls: put it back there, as the patch does.
- Every test of the page needs the login, so the test set-up gives it.
- The glossary gets **Farm code** (_gårdskode_), and the verify guide a page for it. In the README and the guide, the sentences that say there is no access code go. «Do not put the page online yet» stays, with the new reason.
- **#18 (the timeline)** may be built at the same time. Its pages are shut by the same check. `no-store` also applies to the pictures it fetches ahead: whichever merges last makes that page hold them itself, as the front page does.

**Start from [`slice-1.patch`](https://github.com/leskraas/lammevakt/tree/agent-evidence/16)**, in the spec run's folder there. It is this ticket, cut out of the first build. It applies to `821f0c3` with `git apply`, and its check passed. Two words in it were redacted when it was published: in `door.server.ts` the cookie's name is `'fjosopptakeren'`, and in `code.spec.ts` the header is `cookie: <redacted>''`. It has not been reviewed.

About 380 changed lines, with tests and docs.

**Out of scope:** the script and the limit on tries (ticket 2); a changed code, the name and icon on the home screen, and going online (ticket 3); user accounts, roles, a forgotten-code flow.

## Design

**Én kode**, approved on #16 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/sketch.html): download it and open it with `?s=<state>`). The points keep their numbers from #16, and only those this ticket builds are here. They win over the pictures. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it.

**Screens to match**
- First time: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-desktop.png) · [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-liggende-844x390.png) · [667 × 375](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-liggende-667x375.png)
- Wrong code: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-feil-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-feil-desktop.png), but with an empty field
- No answer: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-utensvar-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-utensvar-desktop.png), but with an empty field

**Match points**

- **M1. Page.** One column, at most 390 px wide, centred, 16 px side padding, ground `bg`. From the top: the icon, 56 px with 13 px corners and `alt=""`; 16 px; `h1` «Fjøset», 28/600, line height 1.2, −0.01em; 24 px; the label «Gårdskode», 17/600; 8 px; the field; 8 px; the message line; 17 px; «Åpne». Nothing else: no help, no instructions, no link.
- **M2. Space above the icon,** plus the safe area: 64 px; 153 px when the screen is at least 600 px wide and at least 600 px high; 16 px on a phone on its side (landscape, at most 500 px high), so «Åpne» ends at 337 px.
- **M3. Field.** `lv-field`: 56 px high, 17/400, 12 px corners, 1 px `edge`, `bg` inside. The code shows as plain text, never as dots. No auto-capitals, autocorrect, autocomplete or spellcheck; `enterkeyhint="go"`, and the keyboard's own key sends the code; at most 200 characters. Spaces around the code do not count.
- **M4. Button.** `lv-btn lv-main`, full width, 56 px high, «Åpne». The only button on the page.
- **M5. Message line.** 15/400, line height 20 px, under the field in every state, `role="status"`, and `aria-describedby` for the field. An icon is 20 px, a 2 px stroke on the 24 px grid, with 8 px to the text. Never amber. Three of its five states are built here:

  | State | Icon | Text | Colour |
  | --- | --- | --- | --- |
  | First time | none | «Du skriver den bare én gang her.» | `muted` |
  | Wrong code | circle with an exclamation mark | «Feil kode. Prøv igjen.» | `text` |
  | No answer | dashed ring | «Får ikke kontakt. Prøv igjen.» | `text` |

- **M6. «Åpne» never moves.** The message line is at least 23 px high; 40 px when the screen is under 360 px wide; 60 px at 250 px or less (text at 200 %).
- **M7. Wrong code,** the part without a script: the field gets a 2 px `text` edge and `aria-invalid`. Keeping what was typed, and the focus, come in ticket 2.
- **M11. The right code** opens the address that was asked for, without animation. The focus on its `h1` comes in ticket 2.
- **M13. No answer,** the part for a missing or wrong `FARM_CODE`: the page stays shut, and only the log says why, without the code.
- **M14,** only the page's title: «Fjøset» (today «Fjøsopptakeren»). The icon on the code page is exactly [`icon.svg`](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/icon.svg).
- **M15.** Controls, focus ring, press and reduced motion are as the design system says. Nothing else moves.
- **M16. One check on the server in front of every address**, also the app's own data calls (`/_serverFn/…`), `/bilde/$id` and addresses that do not exist, so an address added later is shut without anyone thinking of it. Without a login a page address shows the code page at that same address, with no redirect; a data call and a picture answer 401 with nothing in them. Open to all are only the icon, the manifest and the built script and style files. They hold nothing from the barn. That the iPhone fetches icon and manifest without the login is expected, not tried.
- **M17. The code is sent by POST only**, also when «Åpne» is tapped before the page has woken up: it must never stand in an address, because addresses end up in logs. A server function is a GET unless it says `method: 'POST'`.
- **M19. Pictures are never kept by the phone.** `/bilde/$id` answers `cache-control: private, no-store` instead of today's `private, max-age=31536000, immutable`, which lets a picture open after the login is gone. An open page still fetches each picture once, because it holds the picture itself.
- **M20. The login** is a cookie like Fødselsuret's: made from the code, so a new code logs every phone out; 400 days, `httpOnly`, `secure`, `sameSite=lax`. Its value never gives away the code.
- **M21. The setting** is `FARM_CODE`, 10 to 200 characters. Outside that the app stays shut (M13).

**New part, as a class and not inline:** the message line under a field. No new tokens.

## Decisions

- **The direction for the code page** (design): Én kode: icon, name, one field and one button, with the critic's fixes, because the critic recommends it: no criterion speaks against it, and it is the code page Fødselsuret already has. Rejected: a page that also explains the app and how to put it on the home screen. Two-way door.
- **What the farmer calls the code** (design): «Gårdskode», because it is the word in the design system and on Fødselsuret, and the criterion's «adgangskode» is read as a translation. Rejected: «adgangskode», which would give one thing two names. Two-way door.
- **What the page promises** (design): «Du skriver den bare én gang her.», because the home-screen app has its own login, so «på denne telefonen» can be untrue. Rejected: Fødselsuret's «Du skriver den bare én gang på denne telefonen.». Two-way door.
- **Where the code page stands** (design): at the address that was asked for, with one check in front of every address, because the right code then opens the page asked for, and later pages are shut by default. Rejected: a redirect to an address of its own. Two-way door.
- **Whether the phone keeps pictures** (design): no: `/bilde/$id` is `private, no-store`, because in the critic's probe a kept copy still opened in Chromium after the login was gone, and pictures from the barn are personal data. Rejected: today's one-year copy; `no-cache`, which checks each time but leaves the picture on the phone's disk. Two-way door.
- **How the code page and the login are built** (spec): the page is plain HTML from the server, and the login is made from the code with scrypt, because nothing of the app then reaches a phone that is not let in, and a short code can't be guessed fast from a stolen login. Rejected: a page in the app itself; Fødselsuret's plain hash. Two-way door.

<details><summary>Original input</summary>

Ticket 1 of 3, cut from #16. The original text is kept there.

</details>

# 2. Fjøsopptakeren: the farm's code 2: ten wrong codes are refused for 10 minutes, and a try is answered on the page

Waits for: ticket 1

## Problem

The code is short enough to type on a phone, so a stranger with the address could guess it by trying many. And in the barn at night a try that reloads the page, empties the field and may never get an answer leaves the farmer not knowing whether he typed it wrong or has no contact.

This is the second of three tickets cut from #16.

## Acceptance criteria

- [ ] The tenth wrong code within 10 minutes is answered «For mange forsøk. Prøv igjen etter 03:23.», with the Norwegian time 10 minutes later, rounded up to a whole minute. Until then the right code is refused too, with the same time. After it, the right code opens the page.
- [ ] While tries are refused, a phone that is already let in goes on showing new pictures.
- [ ] A try is answered without the page loading again: the button says «Prøver» for at least 600 ms, a second tap sends nothing, and after «Feil kode. Prøv igjen.» what was typed is still there and the field has the focus. A tap with an empty field sends nothing.
- [ ] **Quality:** Failure: with the receiver stopped, or the phone without a connection, the door stays shut also for the right code, the page says «Får ikke kontakt. Prøv igjen.» within 7 seconds, and what was typed is still there.
- [ ] **Quality:** Security: of 20 wrong codes sent at the same moment, 9 are answered «wrong» and 11 are refused. The receiver answers 401 without the app's key, and is told only «right» or «wrong», never the code.

## Scope

The count on the receiver, the app that asks it, and the code page's own small script, in `pocs/fjosopptakeren/`.

- 10 wrong codes in 10 minutes, one count for the whole farm, kept in the receiver's memory.
- The form still works without the script, and then the field is empty after a try: sending back what was typed could put the right code in an answer.
- After the right code, the focus is on the opened page's `h1`.
- An older receiver can't count, so with one the new app lets nobody new in. Say so in the README.
- The receiver's README and the verify guides get the new address and how to drive the count.

**Start from the first build**, [build.patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/implement-2026-12-23T113318Z/build.patch): `receiver/tries.py`, `do_POST` in `web.py`, tests 23 and 24, `code-page.js`, the focus in `__root.tsx`, and in the code page the refused state and the templates. Take what this ticket needs; it is a help, not a rule. Redacted words in it: `signal: <redacted>(…)` is `AbortSignal.timeout(…)`, and its part for `receiver.server.ts` must be put in by hand.

About 260 changed lines, with tests and docs.

Debt: a stranger who keeps guessing keeps new phones out, since the count is the whole farm's.
Debt: a restart of the receiver forgets the count.

**Out of scope:** a limit per phone or address; a limit in Fødselsuret, which opens with the same code; a changed code, the home screen and going online (ticket 3).

## Design

**Én kode**, approved on #16 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/sketch.html): download it and open it with `?s=<state>`). The points keep their numbers from #16, and only those this ticket builds are here. They win over the pictures. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it.

**Screens to match**
- Checking: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-prover-mobile.png)
- Wrong code: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-feil-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-feil-desktop.png)
- Refused: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-sperret-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-sperret-desktop.png) · [844 × 390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-sperret-liggende-844x390.png)
- Refused, worst case: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-verst-laast-mobile.png) · [320](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-verst-laast-320.png) · [200 % text](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-verst-laast-200pct.png)
- No answer: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-utensvar-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-utensvar-desktop.png)

**Match points**

- **M5. Message line,** one more state: refused, with a clock icon, «For mange forsøk. Prøv igjen etter 03:23.», in `text`.
- **M6. «Åpne» never moves.** The message line is at least 23 px high; 40 px when the screen is under 360 px wide; 60 px at 250 px or less (text at 200 %).
- **M7. Wrong code.** What was typed stays, the field gets a 2 px `text` edge and `aria-invalid`, and has the focus.
- **M8. Refused.** The tenth wrong code within 10 minutes is answered with this, not with «Feil kode»: that is meant. The time is 10 minutes after the tenth, in Norwegian time, rounded up to a whole minute. Until then the right code is refused too, and a refused try does not make the wait longer. No error edge. «Åpne» looks as usual and still answers. The page never says how many tries are left.
- **M9. While checking.** The button says «Prøver» on `pressed` with `aria-disabled`, the field is read-only, and the message line goes back to what it said when the page opened. At least 600 ms, so a second «Feil kode» is seen as new. A second tap sends nothing.
- **M10. Empty field.** A tap puts the focus in the field. Nothing is sent, and it is no try.
- **M11. The right code** opens the address that was asked for, without animation, with the focus on its `h1`.
- **M13. No answer** covers a server or receiver that does not answer, and a missing or wrong setting. The page stays shut, what was typed stays, and only the log says why, without the code or the key.
- **M15.** Controls, focus ring, press and reduced motion are as the design system says. Nothing else moves.
- **M17. The code is sent by POST only**, also when «Åpne» is tapped before the page has woken up: it must never stand in an address, because addresses end up in logs. A server function is a GET unless it says `method: 'POST'`.
- **M18. Who decides what.** The app checks the code and tells the receiver only «right» or «wrong», never the code. The receiver answers in one step: let in, wrong, or refused until a time. One step, so many tries at once cannot slip past. One count for the whole farm. No answer from the receiver: the door stays shut, with the no-answer message. A phone already let in is checked by the app alone, and notices nothing of the count.

**New part, as a class and not inline:** the light button's busy look, if ticket 1 has not already made it. No new tokens.

## Decisions

- **How the wait is shown after 10 wrong codes** (design): a clock time, «Prøv igjen etter 03:23», 10 minutes after the tenth, and «Åpne» still answers, because a clock time stays true for as long as it stands there, and nothing has to wake up. Rejected: a countdown; a greyed-out button; the number of tries left. Two-way door.
- **Where wrong codes are counted** (design): on the receiver, one count for the whole farm; the app tells it only right or wrong, because Vercel can run several copies of the app, and each would count for itself and forget. Rejected: memory in the app; Neon, a database for one counter; Vercel's firewall, which is set by hand, counts right codes too, gives no clock time and can't be tested here. Two-way door.
- **What the page says when nothing answers** (design): the form stays, with «Får ikke kontakt. Prøv igjen.», because what was typed is kept, and the short text fits on one line so the button doesn't move. Rejected: a page of its own, as on Fødselsuret; the longer «Får ikke kontakt med Lammevakt». Two-way door.

<details><summary>Original input</summary>

Ticket 2 of 3, cut from #16. The original text is kept there.

</details>

# 3. Fjøsopptakeren: the farm's code 3: a changed code, the home screen, and ready to go online

Waits for: ticket 2

## Problem

The farmer opens the app from the phone's home screen, like any other app, and there it needs its own name and icon. When the owner changes the code, a page that is open must not go on showing the barn, and a farmer who then types the old code at night must not just be told it is wrong. And the owner needs to know what to do to put the page online.

This is the last of three tickets cut from #16. After it the page can go online.

## Acceptance criteria

- [ ] With the page open and a picture showing, a new code in the app's settings makes the picture go away within 6 seconds, and «Koden er byttet. Skriv den nye.» stands there instead. The old code is then answered «Feil kode. Prøv igjen.», and the new one opens the page.
- [ ] A phone that opens the app with a login from the old code gets the same message. A phone without a login gets «Du skriver den bare én gang her.».
- [ ] The app is called «Fjøset» with the barn icon when it is added to the home screen, and is set to open at `/` without browser bars. Checked in the manifest and the page's head, on the code page and on the page behind it.
- [ ] **Quality:** Security: without the login the icons and the manifest are answered, and hold nothing from the barn. A page, a picture and a data call still are not.

## Scope

An open page that gives way when it is refused, the name and the icons, and the text that lets the owner put the page online, in `pocs/fjosopptakeren/`.

- **README, for the owner, in this order:** (1) update the receiver on its machine; (2) enter the settings in Vercel: `FARM_CODE`, `RECEIVER_URL`, `RECEIVER_KEY`, and `CAMERA` when it is not `cam-1`; (3) put the app online. Return the same three as `human_steps`. A new code logs every phone out.
- **The code is already chosen**, for Fødselsuret (#33), and the owner enters the same one here. The app checks only that it has 10 to 200 characters. «Small letters, digits and single hyphens» is advice for a new code, not a rule that refuses the one in use. Say that it must be hard to guess: Fødselsuret opens with the same code and does not limit tries.
- **README, for the farmer:** type the code in Safari first, then add the page to the home screen. In the other order he types it twice.
- «Do not put the page online yet» goes.
- An ADR of its own: one farm code opens every POC's app, and in this app every address is shut by default. The number is the next free one.
- The verify guide says how to change the code while a page is open.

**Start from the first build**, [build.patch](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/implement-2026-12-23T113318Z/build.patch): `start.ts` (`serverFns.fetch`), `changeCode` in `e2e/barn.ts`, the changed state in the code page, `public/`, `head.ts`, the README's «Put it online» and ADR 0006. It is a help, not a rule. The icons are in the patch as binaries (`git apply --binary`), and also with the sketch: [icon.svg](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/icon.svg) · [180 px](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/icon-180.png) · [512 px](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/icon-512.png).

About 150 changed lines, with tests and docs. The PNG files don't count.

**Not checked here:** a real iPhone: the name under the icon, the login copied into the home-screen app, and the 90 days there. They belong to the run at the first farm (#1).

**Out of scope:** creating the Vercel project, entering the values and updating the receiver's machine, which are the owner's steps; how to add the page to the home screen, shown in the app (#20); web push (#20).

## Design

**Én kode**, approved on #16 ([canvas](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/canvas.html) · [working sketch](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/sketch.html): download it and open it with `?s=<state>`). The points keep their numbers from #16, and only those this ticket builds are here. They win over the pictures. Backticked names are tokens or `lv-` classes in [`docs/design/`](https://github.com/leskraas/lammevakt/blob/main/docs/design/README.md): copy what is used into the app, never import it.

**Screens to match**
- The code was changed: [390](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-byttet-mobile.png) · [1440](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-byttet-desktop.png)
- The icon and its name: [on a drawn home screen](https://github.com/leskraas/lammevakt/blob/agent-evidence/16/design-2026-12-23T110958Z/en-kode-hjemskjerm-mobile.png)

**Match points**

- **M5. Message line,** the last state: the code was changed, no icon, «Koden er byttet. Skriv den nye.», in `text`.
- **M12. The code page takes an open page's place** when an open page is refused: the picture goes, the message is «Koden er byttet. Skriv den nye.», and the focus goes to the `h1` «Fjøset». This happens at the page's next question, within 5 seconds. Today `useNewest` would show «Får ikke kontakt med Lammevakt», so it must tell a refusal from no answer. A phone that opens the app with a login that no longer fits gets the same message; one without a login gets the hint.
- **M14. Name and icon.** «Fjøset» everywhere the farmer sees a name: under the icon, on the code page and as the page title (today «Fjøsopptakeren»). The icon is exactly `icon.svg`: square, the phone rounds it. PNG at 180 px for the iPhone, 192 and 512 in the manifest. Opened from the home screen it starts at `/`, without browser bars, with `bg` behind the status bar.
- **M15.** Controls, focus ring, press and reduced motion are as the design system says. Nothing else moves.
- **M16. One check on the server in front of every address**, also the app's own data calls (`/_serverFn/…`), `/bilde/$id` and addresses that do not exist, so an address added later is shut without anyone thinking of it. Without a login a page address shows the code page at that same address, with no redirect; a data call and a picture answer 401 with nothing in them. Open to all are only the icon, the manifest and the built script and style files. They hold nothing from the barn. That the iPhone fetches icon and manifest without the login is expected, not tried.

## Decisions

- **One code for both apps** (design): the same code as Fødselsuret; the owner enters the same `FARM_CODE` in both Vercel projects, because two codes under one name would give «Feil kode» for a code that is right in the other app. Rejected: a code of its own for each app. Two-way door.
- **The name and icon on the phone** (design): «Fjøset», with the barn from the page's own empty frame, because it is already the page's heading, and «Fjøsopptakeren» is probably too long for the place under an iPhone icon. Rejected: «Fjøsopptakeren»; a short name under the icon and a long one on the page; the design system's Lammevakt icon, which stands for the whole product. Two-way door.
- **What a phone sees when the code is changed** (design): «Koden er byttet. Skriv den nye.», and the picture goes away within 5 seconds, because otherwise he types the old code at night and is told it is wrong. Rejected: the ordinary code page; «Får ikke kontakt», which is what today's page would say. Two-way door.

<details><summary>Original input</summary>

Ticket 3 of 3, cut from #16. The original text is kept there.

</details>
