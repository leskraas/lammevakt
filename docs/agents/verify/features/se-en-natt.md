# Lammevakt: «Se en natt»

`pocs/fjosopptakeren/src/example/`, on the screens in `src/screens/`. At `/se-en-natt` from «Gården», and inside `/inn` for a stranger.

- **Eight steps** on drawn pictures: she is restless, the lambing is under way, the water bag, the alert on a locked phone, a lamb is born,
  the alert 10 minutes before the limit, 4 minutes over it, and the morning.
- **Marked on every step**: «Tegnet eksempel» at the top, and «Lammevakt leter ikke etter lam ennå.» at the bottom or in the last step's words.
- «La natta gå» goes on. «Stemmer ikke» gives «Tatt tilbake i eksempelet» with «Angre», and «Jeg tar den» gives «Du tar den».
- The last step has «Se den igjen» and the way back. «Avslutt» on any step goes back to where it was opened from.
- **It asks for nothing**: after the page has loaded there is no request, nothing in `localStorage`, and no alert on any phone. Watch the network.
- Outside it nothing is an example: no drawn picture, name or number, and no button or tab for what comes later (#202).
- `pnpm --dir pocs/fjosopptakeren one-file` makes `dist/lammevakt.html`, the same night as one file that opens without a server.

`e2e/se-en-natt.spec.ts` plays all of it at 195, 320, 390 and 1440 px, and `e2e/contrast.spec.ts` measures the text over the drawn pictures.
Evidence: a screenshot of each step, and the list of requests.
