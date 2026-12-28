# Gården and Kameraet: how everything stands

`pocs/fjosopptakeren/src/`: `routes/garden.tsx`, `routes/kameraet.tsx`, `screens/Farm.tsx` and `screens/Camera.tsx`. Launch as [newest-picture.md](newest-picture.md) says.

- The three tabs «Fjøset», «Natta» and «Gården» are at the bottom of the pages, and there are no others until #202.
- **«Gården»**, `/garden`, has four rows, each with how it stands now: «Kameraet» («Sender», «Ingen bilder siden 02:34», «Ikke koblet til», «Får ikke kontakt med Lammevakt»),
  «Varsler» («På for denne telefonen», «Av …»), «Hvem er med» («Du, Kari, Per og 6 til»; «Alle som ser bildene» when the list can't be read) and «Se en natt» («Et tegnet eksempel»).
  They open «Kameraet», [Varsler](alerts.md), [Hvem er med](access.md) and [Se en natt](example-night.md). Under them: «Bare de som er med, ser bildene fra fjøset.»
- **«Kameraet»**, `/kameraet`: the picture, «Siste bilde», «For 4 sek siden», «Tall for 7 dager» and «Koble til på nytt», which opens [Koble til kamera](connect-camera.md). It never says how
  often the camera takes a picture. From a minute without one: «Ingen bilder siden 02:34.», «Er kameraet på?» and «Har fjøset nett?». Before the first picture: «Kameraet er ikke koblet til.»
  Without an answer: as «Fjøset».
- How often they ask: the [budgets](../README.md#budgets).

`e2e/look.spec.ts` drives every state of both, at 195, 320, 390 and 1440 px and at 844 × 390. It also measures the contrast of every word over an all-white picture on «Fjøset», «Kameraet»,
«Koble til kamera» and the ten minutes, plain, with less transparency and with more contrast.
