# Ten minutes: every picture in them, one at a time

`pocs/fjosopptakeren/src/routes/natta.$ten.tsx`, at `/natta/2027-04-07T00:20Z`.

## Sub-features

- A tap on a picture in [Natta](natta.md) opens its ten minutes on that picture. Another way in opens the first one.
- The picture whole in a 16:9 box, its time to the second as the heading, «Bilde 17 av 40» and «02:20–02:30». The
  newest ten minutes end at the time of asking: «06:40–06:41». Ones that have not started are shown whole.
- «Forrige» and «Neste» step through every picture in the order received, also two with the same time.
- On the last picture «Neste» reads «Til 02:30», the time of the next picture there is, and leads to it. On the first,
  «Forrige» reads «Til 02:19», or «Til 23:41» across a gap. The address, the title, the count, the range and the slider
  follow. With nothing newer, or nothing older in the last 24 hours by the receiver's clock, the button keeps its place and
  its word, has no surface and does nothing. Pictures that came after the list was fetched are not in it.
- The slider reaches any picture in one drag, and with the arrow keys, Home and End. It says «02:24:01, bilde 17 av 40».
  With one picture, or until the list is here, it is hidden and its room is empty. While it has the focus, the time and the
  count are not announced (`aria-live="off"`), since it says both.
- The address is in UTC, so the 02:20 that comes twice in October has two. A reload opens the same ten minutes.
  An address that is no ten minutes (`…T00:25Z`, 30 February) is `404`, «Siden finnes ikke».
- «Natta» at the top and the phone's own back go to the same place in the list, with the focus on the picture that
  was tapped, also after a reload or when the farmer has gone on into other ten minutes. Steps are not in the history.
- On a phone on its side (at most 500 px high and at least 560 wide) the picture fills the height, with the rest in a 264 px column on its right. On a lower screen the column scrolls and the picture stays.
  Under 360 px high the frame of a picture that can't be fetched ends above the bar, so its «Prøv igjen» can be reached.
- «Måtte hjelpe» and «Lam født» at the bottom edge mark the picture shown: [marks.md](marks.md).
- A picture that has come is not downloaded again before Natta is left: not on the way back, nor on a step back, nor when the
  ten minutes are opened again. The next two and the previous one are fetched ahead, one at a time
  and after the one shown, also the nearest one past an end.
- A slow picture: the time, the count and the slider follow at once. The last picture shown stays, dimmed, with «Henter 02:24:46»
  on it, or the box is empty but for those words when none has been shown. In a drag a picture is fetched after 120 ms at rest.
  The one wanted gets the whole link: downloads on their way for pictures passed by or fetched ahead are given up.
- A picture that can't be fetched, or has not come in 20 seconds: a dashed frame with «Får ikke hentet 02:24:46» and «Prøv igjen»
  («Prøver» while it asks). The others can still be stepped to, and stepping back to it tries again. One that comes late is shown.
  A screen reader is told (`aria-live`), but not of «Henter».
- Until the list is here the count is empty, and taps on «Forrige» and «Neste» are kept and taken when it comes, also on into
  other ten minutes.
- A list that has not come in 5 seconds, or fails: «Får ikke hentet bildene» where the count stands and «Prøv igjen» where the
  slider stands. The picture and its time stay, nothing moves, «Forrige» and «Neste» look off, and the kept taps are dropped.
  On a phone on its side «02:20–02:30» gives way to the words. The focus goes to the time when «Prøv igjen» has worked.
  Opened by the address, with no picture known, an empty dashed frame with the barn icon stands in the picture's place.
- The list of ten minutes that are over is kept until the page is left, so going back into them asks for nothing.

Ten minutes without pictures show only «02:00–02:10», where the buttons lead, and the two marks looking off.

## Driving it with Playwright

Launch as [newest-picture.md](newest-picture.md) says and fill a day as [natta.md](natta.md) says.

- Open one with `getByRole('link', { name: 'Bilder fra 06:40' })`. The count is `getByRole('status').first()`, the time `h1`. The last status is the bar over the marks.
- A button that leads nowhere has `aria-disabled`, not `disabled`: it keeps the focus.
- The buttons change their names at the ends: take the first and the last button in `.steps`. The slider is
  `getByRole('slider', { name: 'Bilde' })`, from 0, and what it says is its `aria-valuetext`.
- With the keyboard: the focus starts on the time. Tab goes to the slider, «Forrige», «Neste» and the two marks, Shift+Tab to «Natta».
- A slow list: hold `/_serverFn/` for 2 seconds with `page.route`, and tap «Neste» twice.
- While a list has failed, «Prøv igjen» comes first of the buttons: find «Forrige» and «Neste» by name then.
- On a slow link: `Network.emulateNetworkConditions`, and tap «Neste» many times fast. Only the last picture is waited for.
- A slow picture: hold `**/bilde/**` with `page.route` and drag far along the slider. One that fails: answer it with 502.
  The next two are here already, so step past them, or drag. The tag is `.lv-tag`, the frame `.no-picture`.
- For the hour that comes twice, stop the receiver's clock as `setClock` in `e2e/barn.ts` does.
- Evidence: screenshots at 195, 320, 390 and 1440 px, and the questions to `/_serverFn/`: 1 to open, 0 on the way back,
  and 1 for each ten minutes gone on into, but 0 for ones that are over and were open already.
- Count downloads without `page.route`, which turns the browser's cache off, and let the browser forget first, with
  `HeapProfiler.collectGarbage` as `forget` in `e2e/barn.ts` does. A way back within seconds hides a second download.
  Do not count while «Fjøset» is open: it downloads the newest picture for itself, and Natta downloads that one again.
