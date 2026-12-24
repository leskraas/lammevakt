# The seven tickets of #181

# 1. Design system: the northern light look in docs/design

Waits for: nothing

## Problem

`docs/design/` describes a look the owner has left. Every task that draws a screen follows it, so nothing can be built in the look he approved until it is written down there.

First of seven tickets cut from #181. It changes `docs/design/` only.

## Acceptance criteria

- [ ] `docs/design/screens.html`, opened in a browser, shows every screen it has today in the new look (M1, M2, M3), and four new examples: the orb searching, rings around ewes in a drawn picture, a sentence that comes word by word, and an alert that grows into its picture when it is tapped.
- [ ] A task that reads only `docs/design/README.md` can answer when the light is used, when it is not, how long it lasts, and which part to use. No rule from the old look that says otherwise is left, and the rules in M11 still stand.
- [ ] In `screens.html` the edge light goes out by itself, and 5 seconds after the last event nothing on the page moves, apart from the example of a search that is still going on.
- [ ] **Quality:** Access: with the example picture changed to an all-white one, every text on glass or on the blurred copy has a contrast of at least 4.5:1, and dashes and field borders at least 3:1. The README gives the measured numbers.
- [ ] **Quality:** Access: `screens.html` can be seen with reduced motion, reduced transparency and more contrast each in its own look. A phone set to more contrast gets the solid surfaces too, because Safari on iPhone does not tell a page about reduced transparency.

## Scope

- `tokens.css`, `components.css`, `README.md` and `screens.html`. The `lv-` names stay, so a POC changes a part's look without changing its markup; only new parts get new names.
- The README's sections on colour, shape and depth, and motion are written anew. «Parts» changes only where the look does. It says that the light is mint, but never a status: a stored mark has a white check, as before.
- The alert that grows and the rings are described here and used by no screen yet: no page shows an alert inside the app, and nothing tells us where in the picture a ewe is.
- Each value in the match points is a start. If one fails a measured criterion, change the value, not the criterion, and write what it became.
- #167 and #178 also change these files. Start from `main` as it is, and keep what they have added.

About 390 changed lines. This is the tightest of the seven. If it grows past 400, keep it whole and say so in the PR: the owner asked for the design system in one PR.

**Out of scope:** every file under `pocs/`; the sky, the welcome and the invitations (#182), beyond one line in the README that the sky stands still and is only for them.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M1. Colours.** Ground `#0b0e10`, text `#f4f7f5`, second-level text `#b9c2c0`, hairline white at 12 %. The light button goes from `#ffffff` to `#e3ebe8` with `#0b0e10` on it. Amber stays `#ffb43d` and means only that a limit is passed. The four colours of the light, mint `#7df2c6`, ice `#7cc8ff`, violet `#a994ff` and rose `#f3a8dc`, stand only in the parts M4 to M7. The sketch's blue shadow under the light button is therefore black here.
- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M3. The picture is the screen.** The whole camera picture, never cropped, from edge to edge. Its own enlarged copy, blurred and dimmed to 28 %, fills the screen from the top edge and goes over into the ground below the picture. Text, cards and buttons stand on the copy and the ground, not on the picture. The tag on an old picture is the one exception. See the picture «Whole picture».
- **M4. The edge light.** Along the edge of the screen in the four colours: a sharp line of 2.5 px, a 7 px one blurred 7 px, and a 16 px one blurred 24 px at 80 %. It turns once in 7 s while it is on, and comes and goes in 0.9 s. It lies over everything and takes no taps. After an answer it is on for about a second, then goes out.
- **M5. The orb.** A ball 148 px across (128 on a short screen) in the four colours round a dark middle. While Lammevakt searches it turns once in 1.6 s and grows and shrinks by 7 %. It stands still otherwise.
- **M6. Rings.** An ellipse in the four colours, 2.4 px, drawn in 0.9 s around each thing Lammevakt has found, 0.17 s after the one before. Only where something has told us the place in the picture.
- **M7. Words.** The sentence Lammevakt answers with is 30/650 and comes word by word: 55 ms between them, each 0.7 s, from 8 px below and blurred. While it searches, the sentence shimmers in the light. The whole sentence is in the page at once, so a screen reader says it once. Clocks, numbers and limits never come this way.
- **M8. Press.** A button shrinks to 95.5 % and springs back in 0.45 s. It never changes place.
- **M9. An alert grows into its picture.** The small picture in the alert becomes the large one in 0.62 s.
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 2. Fjøsopptakeren: every page in the new colours, on glass

Waits for: 1

## Problem

The farmer's app has the old grey-green look on every page. The design system has the new one, and the pages must follow before the picture and the light can come.

Second of seven tickets cut from #181.

## Acceptance criteria

- [ ] Every page of the app, the one for the farm's code too, has the new ground, text, buttons, surfaces and fields. No page shows a colour from the old look. The strip behind the phone's status bar, and the screen while the home-screen app opens, have the new ground.
- [ ] Amber stands exactly where it stood: a gap going on now that has passed 10 minutes, and nothing else. What we don't know is still dashed, and a mark that is stored has a white check, never a coloured one.
- [ ] The words, the order of the controls and what each does are as before. No button moves when a page changes state, at 320 and 390 px and with the text at 200 %.
- [ ] **Quality:** Access: every text has a contrast of at least 4.5:1, dashes and field borders at least 3:1. Nothing scrolls sideways at 195, 320, 390 and 1440 px, and axe finds nothing serious or critical in any state.
- [ ] **Quality:** Access: the pages can be seen with reduced motion, reduced transparency and more contrast each in its own look, and more contrast gives the solid surfaces as well.

## Scope

- `src/styles.css`, the ground colour in the page head and in the manifest, and the tests that name an old colour. The `lv-` names stay.
- Heights change: a button goes from 56 to 58 px. The rooms the pages keep so that nothing moves are worked out from these heights, so work them out again.
- The camera picture stays where it is in this ticket; the third one makes it fill the screen. The light comes in the fifth.
- The verify guide, where it names a colour.

About 270 changed lines.

**Out of scope:** the picture's place and size, the light, the receiver's own page, the app icon.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M1. Colours.** Ground `#0b0e10`, text `#f4f7f5`, second-level text `#b9c2c0`, hairline white at 12 %. The light button goes from `#ffffff` to `#e3ebe8` with `#0b0e10` on it. Amber stays `#ffb43d` and means only that a limit is passed. The four colours of the light, mint `#7df2c6`, ice `#7cc8ff`, violet `#a994ff` and rose `#f3a8dc`, stand only in the parts M4 to M7. The sketch's blue shadow under the light button is therefore black here.
- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M8. Press.** A button shrinks to 95.5 % and springs back in 0.45 s. It never changes place.
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 3. Fjøsopptakeren: the picture is the screen on «Fjøset» and «Koble til kamera»

Waits for: 2

## Problem

The farmer opens the app to see the barn, and the picture is a strip between a bar and a list. In the approved look the barn fills the screen. But a camera picture is wide and a phone is tall: filled to the edges, it would hide the sides of the pen, where the ewe may be lying.

Third of seven tickets cut from #181.

## Acceptance criteria

- [ ] On «Fjøset» and «Koble til kamera» the whole picture stands from edge to edge, and its own blurred, dimmed copy fills the screen behind the heading and the glass. A picture in 16:9 and one in 4:3 are both whole. Nothing lies over the picture but the tag on an old one.
- [ ] When pictures stop, the picture and its copy are dimmed and tagged «Gammelt bilde, 02:34», and the number is amber from 10 minutes. Before the first picture there is a dashed frame on the plain ground, with no copy and no example picture.
- [ ] The number with its limit, «Se natta» and the two marks are on the screen without scrolling at 390 × 844. No button moves between seeing, waiting, blind and no answer. With the phone on its side the whole picture, the number and the marks can still be reached.
- [ ] **Quality:** Access: with an all-white camera picture every text on both pages has a contrast of at least 4.5:1, with reduced motion, reduced transparency and more contrast each in its own look. Reduced transparency and more contrast have no copy behind.
- [ ] **Quality:** Speed: each picture is downloaded once, though it is shown twice, and the page asks no more often than today's budget. When a new picture comes, it and its copy change together, without a blink.

## Scope

- The picture part the two pages share, «Fjøset» itself, and their styles. «Koble til kamera» is the page in the app, not the receiver's.
- The copy says nothing to a screen reader.
- A hint, not a demand: a copy drawn only a few pixels wide and scaled up is soft without a blur filter, which costs the phone more.
- #178 puts «Fjøset» in two columns when the phone is on its side. Keep that if it is merged.
- #177 will put a row about alerts on «Fjøset». It is not part of this.
- The verify guide for the two pages, and the budget table if a number changes.

About 280 changed lines.

**Out of scope:** «Natta» and the ten minutes (fourth ticket), the light (fifth), zooming.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M3. The picture is the screen.** The whole camera picture, never cropped, from edge to edge. Its own enlarged copy, blurred and dimmed to 28 %, fills the screen from the top edge and goes over into the ground below the picture. Text, cards and buttons stand on the copy and the ground, not on the picture. The tag on an old picture is the one exception. See the picture «Whole picture».
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 4. Fjøsopptakeren: the picture is the screen in the ten minutes, and «Natta» follows

Waits for: 3

## Problem

When the farmer looks through the night, he looks at pictures. In the ten minutes the picture still stands as a strip above the controls, unlike «Fjøset», which it is opened from.

Fourth of seven tickets cut from #181.

## Acceptance criteria

- [ ] In the ten minutes the whole picture stands from edge to edge with its blurred, dimmed copy behind it. The time, the slider, «Forrige» and «Neste» stand below it, and none of them moves from one picture to the next.
- [ ] With the phone on its side the whole picture is as high as the screen, and the controls stand beside it.
- [ ] While a picture is on its way, the last one and its copy are dimmed, tagged «Henter 02:24:46». One that can't be fetched is the dashed frame with «Prøv igjen» on the plain ground, without a copy.
- [ ] On «Natta» every small picture is whole. A gap is a dashed row with its length, and one going on now is amber, as before.
- [ ] **Quality:** Speed: opening «Natta», opening ten minutes, stepping and dragging fetch no more pictures than the budget table allows today, and no picture is downloaded twice.

## Scope

- The ten minutes, «Natta», their styles and tests. The copy is made as in the third ticket.
- A picture here is one held element that is moved, not made anew, so that it is never downloaded again. The copy must not break that.
- #178 puts the two marks in the ten minutes. If it is merged, they stand on glass as on «Fjøset».
- Contrast is measured with an all-white picture as in the third ticket, and the three other looks (M10) hold here too.
- The verify guides for both pages.

About 230 changed lines.

**Out of scope:** the light, a small picture that grows into the large one (that is for alerts, M9), zooming.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M3. The picture is the screen.** The whole camera picture, never cropped, from edge to edge. Its own enlarged copy, blurred and dimmed to 28 %, fills the screen from the top edge and goes over into the ground below the picture. Text, cards and buttons stand on the copy and the ground, not on the picture. The tag on an old picture is the one exception. See the picture «Whole picture».
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 5. Fjøsopptakeren: the edge lights up when Lammevakt finds something or answers

Waits for: 2

## Problem

Nothing in the app shows the difference between a page that stands still and a Lammevakt that has just understood something. The northern light is that difference, and it is worth something only if it is rare.

Fifth of seven tickets cut from #181.

## Acceptance criteria

- [ ] The edge lights up once each time one of these happens: a mark is stored, the first picture comes while «Koble til kamera» is open, or alerts are turned on. If the page can already say what Claude sees in the first picture, the edge is also lit while Claude looks.
- [ ] The edge stays dark for everything else: a page that opens or fetches, each new picture on «Fjøset», «Prøv igjen», «Angre», a mark that was not stored, and pictures that stop.
- [ ] «Første bilde er kommet» and «Varsler er på» come word by word. A screen reader says each sentence once and whole. The bar about a mark still says «Lam født 03:12» at once.
- [ ] **Quality:** Calm: within 5 seconds after the event the edge is dark and nothing on the page moves, and that also holds when nothing has happened. The light raises the average brightness of the screen by at most 4 percentage points of white, and a tap goes through it.
- [ ] **Quality:** Access: with reduced motion the light fades in and out without turning, and the words are there at once.

## Scope

- One part for the edge light and one for the words, used by the three pages, with their styles and tests.
- **How to measure.** Nothing moves: the browser's own list of running animations (`document.getAnimations()`) is empty. Brightness: the mean relative luminance of a screenshot with the light at its strongest, less one without it. In the sketch it is 3 percentage points.
- A second event while the light is on lets it stay on; it does not blink.
- New pictures come every 5 to 15 seconds. Lit for each of them, the light would never be off and would mean nothing, so only the first one counts.
- «Ser etter dyr» comes with #184. If it is not merged when this starts, #184's page gets the light from this part afterwards.
- The verify guides for marks, alerts and «Koble til kamera».

About 270 changed lines.

**Out of scope:** the orb (sixth ticket), rings, an alert that grows, sound and vibration.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M4. The edge light.** Along the edge of the screen in the four colours: a sharp line of 2.5 px, a 7 px one blurred 7 px, and a 16 px one blurred 24 px at 80 %. It turns once in 7 s while it is on, and comes and goes in 0.9 s. It lies over everything and takes no taps. After an answer it is on for about a second, then goes out.
- **M7. Words.** The sentence Lammevakt answers with is 30/650 and comes word by word: 55 ms between them, each 0.7 s, from 8 px below and blurred. While it searches, the sentence shimmers in the light. The whole sentence is in the page at once, so a screen reader says it once. Clocks, numbers and limits never come this way.
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 6. Receiver: «Koble til kamera» in the new look, with the orb while it searches

Waits for: 1

## Problem

The first time Lammevakt does something the farmer can watch is when it searches the barn for his camera. The receiver's page shows it as still, grey circles, so he can't see that anything is going on in the minute it may take.

Sixth of seven tickets cut from #181.

## Acceptance criteria

- [ ] Every step of the page has the new ground, text, buttons and fields, with the same words and controls as before.
- [ ] From the tap on «Let etter kameraet» until the search ends, the orb turns, the edge is lit and «Leter i fjøset» shimmers. When the camera is found, the sentence comes word by word, and within 5 seconds the edge is dark and nothing moves.
- [ ] When no camera is found the edge goes dark at once, and the page says so in a dashed frame. Before the search the orb stands still and the edge is dark.
- [ ] **Quality:** Security: the page still loads nothing but its own files from the receiver and what it asks the camera for, and asks the camera no more often than before. The camera's password is nowhere it was not before.
- [ ] **Quality:** Access: with reduced motion, reduced transparency and more contrast each in its own look, where the words alone say that it searches. Nothing scrolls sideways at 195, 320 and 390 px, and axe finds nothing serious or critical in any step.

## Scope

- The page's own HTML, styles and script in the receiver, and its browser tests. The orb takes the place of the circles in the steps that have them.
- The picture from the camera stays whole on the plain ground, **without a blurred copy**: its address holds the password, and a second element could ask the camera again.
- On an iPhone too old for the light to turn, it stands still. The page still works there.
- «How to measure» for the light is the same as in the fifth ticket: nothing in the browser's list of running animations, and at most 4 percentage points brighter.
- #159, #160 and #162 add steps to this page. They follow this look if they come later, and are included if they are merged first.
- The verify guide for the page.

About 190 changed lines.

**Out of scope:** how the search works, new steps, the page of the same name in the app.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M1. Colours.** Ground `#0b0e10`, text `#f4f7f5`, second-level text `#b9c2c0`, hairline white at 12 %. The light button goes from `#ffffff` to `#e3ebe8` with `#0b0e10` on it. Amber stays `#ffb43d` and means only that a limit is passed. The four colours of the light, mint `#7df2c6`, ice `#7cc8ff`, violet `#a994ff` and rose `#f3a8dc`, stand only in the parts M4 to M7. The sketch's blue shadow under the light button is therefore black here.
- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M4. The edge light.** Along the edge of the screen in the four colours: a sharp line of 2.5 px, a 7 px one blurred 7 px, and a 16 px one blurred 24 px at 80 %. It turns once in 7 s while it is on, and comes and goes in 0.9 s. It lies over everything and takes no taps. After an answer it is on for about a second, then goes out.
- **M5. The orb.** A ball 148 px across (128 on a short screen) in the four colours round a dark middle. While Lammevakt searches it turns once in 1.6 s and grows and shrinks by 7 %. It stands still otherwise.
- **M7. Words.** The sentence Lammevakt answers with is 30/650 and comes word by word: 55 ms between them, each 0.7 s, from 8 px below and blurred. While it searches, the sentence shimmers in the light. The whole sentence is in the page at once, so a screen reader says it once. Clocks, numbers and limits never come this way.
- **M8. Press.** A button shrinks to 95.5 % and springs back in 0.45 s. It never changes place.
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>

---

# 7. Fødselsuret: the new look, and the light when a step is stored

Waits for: 1

## Problem

Fødselsuret is what the farmer has open beside a ewe that is lambing. It has the old look, and beside a new «Fjøset» it would seem to be another product.

Last of seven tickets cut from #181.

## Acceptance criteria

- [ ] Every page (the lambings, one lambing, «Ferdige», the farm's code and «Ingen kontakt») has the new ground, text, buttons, surfaces and fields. The words, the order of the controls and the order of the lambings are as before, and no button moves that stands still today.
- [ ] The number and its limit are still the largest on a clock. Amber stands exactly where it stood: a Nortura limit that is passed. What is not saved is still in a dashed frame.
- [ ] The edge lights up once when a start, a step, «Ferdig» or a new time is stored. It stays dark when a page opens, when a minute passes, when a limit is passed, for «Angre», and for anything that was not saved.
- [ ] **Quality:** Calm: within 5 seconds after a step is stored the edge is dark and nothing on the page moves. The light raises the average brightness of the screen by at most 4 percentage points of white, and a tap goes through it.
- [ ] **Quality:** Access: every text has a contrast of at least 4.5:1, also on the fixed bar at the bottom with the list scrolled behind it, with reduced motion, reduced transparency and more contrast each in its own look. Nothing scrolls sideways at 195, 320, 390 and 1440 px, and axe finds nothing serious or critical.

## Scope

- `src/styles.css`, the ground colour in the page head, one part for the edge light, and the tests that name an old colour. The `lv-` names stay.
- There is no camera picture here, so the cards lie on the plain ground and are drawn without blur. Only the start bar and the undo bar have something behind them.
- A new row still holds a lighter tone for 1.6 seconds, and taps are still ignored for 600 ms after the list changes order.
- The light is copied from the design system, not from Fjøsopptakeren (ADR 0001). «How to measure» is the same as in the fifth ticket: nothing in the browser's list of running animations (`document.getAnimations()`), and the mean relative luminance of two screenshots.
- The verify guide.

About 330 changed lines. If it grows past 400, the light moves out into a ticket of its own.

**Out of scope:** alerts (#13), the way in without a code (#182), new functions.

## Design

Pictures of the sketch and all match points stand in the `Design` section of #181, with the same numbers. Where a picture and a match point differ, the match point wins. No new drawing is needed.

- **M1. Colours.** Ground `#0b0e10`, text `#f4f7f5`, second-level text `#b9c2c0`, hairline white at 12 %. The light button goes from `#ffffff` to `#e3ebe8` with `#0b0e10` on it. Amber stays `#ffb43d` and means only that a limit is passed. The four colours of the light, mint `#7df2c6`, ice `#7cc8ff`, violet `#a994ff` and rose `#f3a8dc`, stand only in the parts M4 to M7. The sketch's blue shadow under the light button is therefore black here.
- **M2. Glass.** Buttons, cards and fixed bars: 30 px corners, blur 26 px with saturation 180 %, a white line along the top edge (28 %) and a hairline around (14 %). Under it lies a **dark tint**, about 78 % of the ground, with a white sheen of 7 % to 3 % on top. The sketch's glass has no tint and can't be read over a bright picture. Blur is used only where something lies behind the glass; on the plain ground the same surface is drawn without it. Buttons are 58 px high, text-only ones 48. Never glass inside glass.
- **M4. The edge light.** Along the edge of the screen in the four colours: a sharp line of 2.5 px, a 7 px one blurred 7 px, and a 16 px one blurred 24 px at 80 %. It turns once in 7 s while it is on, and comes and goes in 0.9 s. It lies over everything and takes no taps. After an answer it is on for about a second, then goes out.
- **M8. Press.** A button shrinks to 95.5 % and springs back in 0.45 s. It never changes place.
- **M10. Three other looks.** Reduced motion: nothing moves, words and rings are there at once, the edge light only fades. Reduced transparency: surfaces are solid `#263033`, without blur and without the copy behind the picture. More contrast: the same solid surfaces, second-level text in the text colour, and a clear border around buttons and cards.
- **M11. Unchanged.** The number 48/600 with its limit beside it is the largest on a clock. Dashed and dotted for the unknown, the three shapes for sight, the words, 48 px touch targets, one column of at most 600 px, dark only.

<details><summary>Original input</summary>

Cut from #181. The original text is kept there.

</details>
