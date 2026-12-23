# Ten minutes: every picture in them, one at a time

`pocs/fjosopptakeren/src/routes/natta.$ten.tsx`, at `/natta/2027-04-07T00:20Z`.

## Sub-features

- A tap on a picture in [Natta](natta.md) opens its ten minutes on that picture. Another way in opens the first one.
- The picture whole in a 16:9 box, its time to the second as the heading, «Bilde 17 av 40» and «02:20–02:30». The
  newest ten minutes end at the time of asking: «06:40–06:41». Ones that have not started are shown whole.
- «Forrige» and «Neste» step through every picture in the order received, also two with the same time. At the first
  and the last one they stop and have no surface.
- The address is in UTC, so the 02:20 that comes twice in October has two. A reload opens the same ten minutes.
  An address that is no ten minutes (`…T00:25Z`, 30 February) is `404`, «Siden finnes ikke».
- «Natta» at the top and the phone's own back go to the same place in the list, with the focus on the picture that
  was opened, also after a reload. Steps are not in the history.
- A picture that has come is not downloaded again before Natta is left: not on the way back, nor on a step back, nor when the
  ten minutes are opened again.
- Until the list is here the count is empty and both buttons look off. A picture on its way leaves the box empty.

Not built yet (#18): the slider (its room is empty), going on past the ten minutes, the phone on its side, and
saying that a list or a picture failed. Ten minutes without pictures show only «02:00–02:10».

## Driving it with Playwright

Launch as [newest-picture.md](newest-picture.md) says and fill a day as [natta.md](natta.md) says.

- Open one with `getByRole('link', { name: 'Bilder fra 06:40' })`. The count is `getByRole('status')`, the time `h1`.
- A button that leads nowhere has `aria-disabled`, not `disabled`: it keeps the focus.
- With the keyboard: the focus starts on the time. Tab goes to «Forrige» and «Neste», Shift+Tab to «Natta».
- For the hour that comes twice, stop the receiver's clock as `setClock` in `e2e/barn.ts` does.
- Evidence: screenshots at 195, 320, 390 and 1440 px, and the questions to `/_serverFn/`: 1 to open, 0 on the way back.
- Count downloads without `page.route`, which turns the browser's cache off, and let the browser forget first, with
  `HeapProfiler.collectGarbage` as `forget` in `e2e/barn.ts` does. A way back within seconds hides a second download.
