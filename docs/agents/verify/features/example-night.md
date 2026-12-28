# Se en natt: the example night, in eight steps

`pocs/fjosopptakeren/src/example/`, at `/se-en-natt`, from «Gården» and from «Varsler», and for a stranger or the farm's first person inside `/inn`.

- Eight steps with «La natta gå»: «Hun er urolig.», «Lamminga er i gang.», «Vannblæra er kommet.», the alert «Nytt lam i fjøset», «Et lam er født.» with «58 min igjen til 1 time» and «Jeg
  tar den», the alert «10 min igjen til 1 time», «Ett lam så langt.» with «4 min over 1 time», and «God morgen. Slik kan ei natt bli.» The two alerts are tapped to go on.
- On every step «Tegnet eksempel», eight strokes, «Avslutt» and «Lammevakt leter ikke etter lam ennå.» The pictures are drawn, never from a barn.
- «Stemmer ikke», «Jeg tar den» and the marks work inside it, with «Angre», and store nothing. It asks the server for nothing and alerts no phone: 0 requests from step 1 to 8.
- «Avslutt» and «Ferdig» go back to where it was opened, and to «Gården» when it was opened by its address. «Se den igjen» starts it over.
- `pnpm --dir pocs/fjosopptakeren one-file` makes the same night as one file, `dist/lammevakt.html`, which asks the network for nothing.

Drive it with the buttons, `getByRole('button', { name })`: while a step moves in there are two of them for a moment, so take the last. The step is in a `status`, «Steg 5 av 8. Et lam er født.»
`e2e/se-en-natt.spec.ts` plays both. Evidence: each step at 195, 320, 390 and 1440 px, and the requests.
