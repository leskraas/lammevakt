# Design system

How every Lammevakt screen looks and speaks. Design and implement tasks start
here. Where this differs from an earlier sketch on an issue, this wins.

- `tokens.css`: colours, spacing, radius and shadows.
- `components.css`: the parts, as `lv-` classes.
- `screens.html`: the seven screens for births, with example data. Open it
  in a browser; it has no build step.
- For people: [the canvas](https://claude.ai/artifact/J4AAfniU8TM2mA4xEEa9p1)
  and [the design system with the analysis](https://claude.ai/artifact/2qNExQau7oNhS2og64JdmX).
  Both are private to the owner.

**What is built is the reference.** `pocs/fjosopptakeren` has every screen of day one in this look (#201), and `pnpm one-file` there makes the
example night with a lambing, to click through without a server. `screens.html` has only what no app in this look has yet: the births, drawn
before the look changed. Take the content from it, and the look from here.

## The idea

Mads wakes at 03:12, half asleep, or stands in the barn with wet hands. Every
screen answers two questions: **how long is left, and can we see the barn?**

1. **One number, a few words.** «10 min over 2 timer». The limit is always on
   the same screen as the number.
2. **Say only what we know.** An old picture looks old. What we don't know is
   dashed or dotted.
3. **Amber means a limit is passed**: a Nortura limit, or 10 minutes without a
   picture. Nothing else is amber. There is no red. **Mint, ice and violet are light, not status**: they are only in the
   light along the edge, in the northern light behind a lambing and on the welcome. The one exception is the dot of
   the step a lambing is on now, in mint, which also has a ring and a word. Never put them on text, a button or a surface.
4. **Never tell the farmer what to do.** Only the time and the limit.
5. **Buttons don't move**, and everything can be undone.

## Words

Screens are in Norwegian bokmål, with the terms in `GLOSSARY.md`.

| Write | Not | Why |
| --- | --- | --- |
| 10 min over 2 timer | Advarsel: grensen er overskredet | The number is the message |
| 38 min uten bilder | Kameraet er nede | We only know that no pictures arrive |
| Kameraet sender | Alt rolig | Until detection works we can't know that it is calm |
| Lam født 03:12 | Merket er lagret! | Say what and when |
| Grense 2–3 timer | Du bør hjelpe nå | The farmer judges |

- Never «hjelp», «ring», «bør» or «skynd deg» in an alert or a status. The
  mark «Måtte hjelpe» is the farmer's own words and stays.
- A button says what the farmer would say, in at most three words.
- Full sentences only where a misunderstanding is dangerous: «Ingen klokke går.»
- Clock: 03:12. Duration: «45 min», «2 t», «2 t 10 min», whole minutes rounded
  down. Beside a start and an end time it is the difference between those two, so
  the three agree. The age of a picture after its time and date, whole hours:
  «Bilde 6. april 20:08:58, 52 t gammelt». Seconds only for the age of the last
  picture, under one minute, and for the time of a picture. Date: «6. april».
- At most 90 words on a screen.
- «Tall for 7 dager» leaves three of these rules, because it is read to judge the POC: seconds for a gap under one
  minute, decimals, and about 175 words.

## Colour

Dark only, because the app is used at night.

| Token | Use |
| --- | --- |
| `bg` | The ground of every screen, and `theme-color` |
| `raised` | A surface on the ground: a lambing, a list |
| `control` | An ordinary button |
| `pressed` | A button while pressed, the undo bar, the chosen segment |
| `line` | A hairline between rows inside one surface, never around anything |
| `track` | The part of a limit line not used yet |
| `edge` | The border of a field, and dashed or dotted shapes for the unknown |
| `muted` | Second-level text: the limit, the start time |
| `run` | Filled line: time passed, or time we have seen |
| `fill`, `on-fill` | The one light button per screen and its text |
| `text` | Numbers, names, body text and the focus ring |
| `past` | A limit is passed. Only this |
| `mint`, `ice`, `violet` | The edge light and the northern light. Mint also on the current step's dot |
| `glass`, `glass-button`, `rim` | A surface and a button: faint light from above over the ground at 78 %, and a 1 px rim, brighter on top |
| `solid` | In place of glass for people who ask for less transparency or more contrast |

Measured on `bg`: `text` 18.0:1, `past` 10.9:1, `muted` 10.6:1, `edge` 6.4:1.

## Type

The phone's own font, always with `font-variant-numeric: tabular-nums`.

| Role | Size / weight | Tracking |
| --- | --- | --- |
| The number | 48 / 600 | −0.035em |
| Its unit (sek, min, lam) | 22 / 600 | −0.015em |
| Words beside it | 19 / 400 | −0.01em |
| The welcome's one line | 40 / 650 | −0.04em |
| What has happened, «Et lam er født.» | 30 / 650 | −0.03em |
| Screen title | 22 / 600 | −0.015em |
| Name of a ewe or pen | 19 / 600 | −0.01em |
| Body and fields | 17 / 400 | |
| Buttons | 16 / 600, the light one 17 | |
| Facts and captions | 15 / 400 | |
| Second line in a button | 14 / 400 | |
| Hours, app names | 13 / 400 | |
| Tabs | 12 / 500 | |

## Shape and depth

- One column, 16 px side margin, at most 600 px wide.
- Three levels, no more: ground, glass (`lv-glass`), and a sheet over the page (`lv-sheet`).
- Glass, buttons, fields and sheets have 30 px corners, an alert 26, thumbnails 8.
- Behind the picture lies its own blurred copy at 26 % (`lv-behind`), so the light of the barn reaches the page.
- Things that belong together share a surface. Never put a surface inside a
  surface; the dashed frame for an unsaved step is the only exception.
- Touch targets are at least 48 px high, and 58 for buttons used in the barn. The two marks are 58 on every screen, also
  a low one; there the other buttons at the bottom go down to 50, and the header to 48.
  A text-only button is at least 44 px wide. The tabs are 44 px high on a phone on its side, where every pixel of height counts.

## Parts

**Page** (`lv-page`, `lv-head`, `lv-main-part`, `lv-foot`, `lv-tabs`). Always in this order: header 56 px, picture, number,
glass, strip, marks, tabs. Only the middle scrolls, and fades into what stands under it. On a low screen the picture gives
way, still whole, so the number is seen without scrolling.

**Strip** (`lv-slip`). One place above the marks for what was just saved with «Angre», who has taken it, or a lambing going
on. It comes above the marks, so they never move. A white tick says stored.

**Line of steps** (`lv-line-of-steps`). Pressveer, vannblære, lam 1, lam 2. Filled: logged. Dashed ring and dotted line: «ikke
logget». Mint dot with a halo: where the lambing is now.

**Edge light** (`lv-edge`). Light around the edge for 4.6 s when a lamb is born, 3 s when alerts are on, 2.4 s when something is
stored. It never starts over while it is lit, takes no taps and says nothing that words don't say too. Its glow is on the
sides; along the top and the bottom only the line of light is, so the small words there keep 4.5:1. It is off with less
transparency or more contrast.

**Northern light** (`lv-light`). Behind the header and the top of the picture on a lambing, never over the ewe.

**Sheet** (`lv-sheet`). From the bottom, a 40 px handle, follows the finger, closes past 45 % or with a flick, on Escape and
on a tap outside. It is a `dialog` of the browser's own. The start of a lambing, its name and the time of a step have it.

**One thing in, one thing out** (`he-` in `src/help.css`). «Skriv eller si det» is a 24 px speech bubble alone in 44 × 44, last in the header of «Fjøset»; «Spør» is the same with its word. Both open a sheet: a 26/650
heading, one field, two or three examples to tap, and where the words go. Then the farmer's words in «», 16 in `muted`, one sentence of ours, and at most three buttons. Three stand under each other, all alike.

**Dashed note** (`lv-later`). A dashed frame for what did not come about: why a picture from the camera was refused.

**Number block** (`lv-num`, `lv-big`, `lv-unit`, `lv-facts`). Time *left to* a
limit, *past* it, or *since* something we know. The words change in the same
minute as the colour. A long time without room breaks between the hours and the
minutes. The fact is on the left below, the limit on the right in `muted`.

**Limit line** (`lv-limit`). How close the limit is. The limit always sits two
thirds in, so the gaps line up down a list whatever the limit is. The first
part fills with `run`, the second with `past`. For straining the second part is
hours 2 to 3; for the others it runs to one and a half times the limit, then
stays full. 10 px high on Fødsler, 5 px in the list on Fjøset. `aria-hidden`:
the text says the same.

**Hours** (`lv-strip`, `lv-strokes`, `lv-hours`, in `lv-glass`). The last 8 hours as 48 strokes, one per ten
minutes. The last one is now. It is on «Fjøset» and on top of «Natta».

| Shape | Means |
| --- | --- |
| Stroke | Pictures arrived |
| Dot | More than half of the ten minutes is missing, or we don't know |
| Open amber frame | A gap going on now |
| Tall white stroke | The farmer's mark |

A gap is never rounded in our favour, and stays on the line after pictures
return. A stroke says that pictures arrived, not that the barn was calm. The
words above give the same in numbers, or whether this phone has been alerted; the SVG has a label.

**Sight status** (`lv-chip`). Three shapes that differ without colour: a ring
with a dot, «Kameraet sender»; a ring with a slash in amber, «Ser ikke
fjøset»; a dashed ring, «Vet ikke», when the app itself gets no answer.

**Camera picture** (`lv-shot`, `lv-img`, `lv-old`, `lv-tag`).
Edge to edge, 16:9, fading into the ground. Never crop it: the ewe may be at
the edge. A picture past the limit is dimmed and tagged «Gammelt bilde, 02:34».
Before the first picture, show a dashed frame (`lv-none`), never an example picture.
In the ten minutes a picture on its way leaves the last one dimmed, tagged «Henter 02:24:46». One that can't be fetched
is the dashed frame with the barn icon, «Får ikke hentet 02:24:46» and «Prøv igjen» inside, without a tag.

**Night grid** (`lv-grid`, `lv-cell`, `lv-thumb lv-whole`, `lv-missing`, `lv-gap`, `lv-gapnow`). One picture per ten minutes,
newest first, three across, a new line for each hour. Four hours at first, and four more for each tap on «Vis fire timer til».
The small picture is whole in a 16:9 box: another shape gets
bars, since the ewe may be at the edge. One that can't be fetched is a dashed box of the same size (`lv-missing`),
with its time. A gap over 10 minutes is a dashed row with its length,
start and end. One going on now stands on top with an amber frame and «06:03–nå» (`lv-gap lv-gapnow`).

**Slider** (`lv-slider`). Through the pictures of ten minutes, one step for each. A native range input, 48 px high, so
the arrow keys, Home and End work: a 10 px track, `run` up to the thumb and `track` after it, and a 28 px thumb in
`text`. It says the time and the place, «02:24:01, bilde 17 av 40». With one picture it is hidden and keeps its room.
When the list of pictures fails, «Prøv igjen» stands in that room.

**Stroke over the slider** (`lv-stroke` in `lv-slides`). 3 × 9 px in `text`, at the top of the slider's box, over what was marked or logged. It stays when the thumb moves. In the film each lamb
and each «Måtte hjelpe» has one.

**Silent note** (`lv-glass lv-silent`, on «Natta»). «Så et lam 03:14. Varslet ikke.» in 17/600, which opens the pictures, the question in `small`, then «Stemmer ikke» and «Stemmer», both alike. Once
answered, what was said stands there, with «Angre».

**What Lammevakt answers with** (`lv-comes`, `src/Words.tsx`). «Første bilde er kommet.», «Jeg ser én søye.» and «Varsler er på.» come word by word: 55 ms between them, .7 s each, from 8 px below. Only
when it has just happened, and never a time, a number or a limit. With less motion they are there at once.

**Lambing** (`lv-lamb`, `lv-steps`, only in `pocs/fodselsuret` so far). Always name, number, facts, line, steps.
Sorted by the limit that comes first; passing time alone never reorders the
list. «Ferdig» sits by the name, far from the steps. A long name wraps. On
Fjøset a lambing is one row: name, number and a thin limit line.

**Table** (`lv-table` in `lv-glass`). One day in a line: its name, how many pictures and the largest gap. At 200 % text each number
has its own line, with the heading in front. Amber only for a gap going on now, from 10 minutes.

**List of rows** (`lv-rows` in `lv-glass`, `lv-row`). A bold name with how it stands under it in `small`, an icon in front when the rows differ,
and an arrow last when it opens a page. The marks on «Merkinger» are such rows without either, one list per day under its date,
with «Fjern» on the right. One that is removed keeps its place (`lv-removed`): its name in 400 and `muted`, «Fjernet», no link, and «Angre» where «Fjern» stood. «Ikke fjernet» has «Prøv igjen» there.

**Switch** (`lv-switch`, a row in `lv-rows`). The whole row is the button: a name, and a 52 × 32 px track on the right. On: the light fill with a dark knob. Off: an outline in `edge`. It moves at
once, and back when it is not stored.

**Can't look** (`lv-glass` in the strip's place on «Fjøset»). «13 min uten å lete etter lam», amber from 10 min, with since when, the limit, and why in `muted`. When the day's limit is reached: «Leter ikke
etter lam nå» and «Igjen fra 00:00», never amber.

**An alert that did not go** (`lv-warning`). Under the clock on a lambing: a crossed bell and «Varsel 03:08 er ikke sendt» or «Varselet er ikke klart», 15/600, not amber. Nothing stands there when all is well.

**Back link** (`lv-word lv-goback`). In the header: an arrow on the left and the name of the page it goes to.

**Button** (`lv-btn`, `lv-main`, `lv-bare`, `lv-logged`). Light, ordinary or
text only, and one light button per screen. Buttons have no border; fields do.
A link to another page is a row, a strip (`lv-slip`) or a button when it is the one thing to do.
While pressed a button has the `pressed` tone, and the light one `#b4c2bd`.
A logged step keeps its place, without a surface, with a check and the time.
When larger text leaves no room side by side, the two steps stand above each other, the start field above its button,
the name above «Ferdig», and «Prøv igjen» above «Forkast» in a dashed frame.

**Time form** (`lv-time`, only in `pocs/fodselsuret` so far). Under a step in the list of steps: «−5 min», «−1 min» and the phone's own time picker on one
line, 48 high, then the allowed range in `muted`, then «Lagre tid» as the light button. The two buttons change only the
field. A time outside the range gets a 2 px `text` edge, an icon and «Må være mellom 01:55 og 03:12.» in the range's
place, and «Lagre tid» in `pressed`. A time that did not get through has a dashed frame there, also while the field is
changed again, and «Prøv igjen». The place has room for the tallest of them (`lv-off` hides the others), so «Lagre tid»
never moves. At 350 px and narrower, and with larger text, the picker stands below the two buttons.

**Time sheet** (`lv-when`). The same in Lammevakt, in a sheet: the step's name, «−5 min», «−1 min» and the time picker, «Mellom 02:13 og 04:26.», «Lagre tid»
as the light button, then «Se bildene» and «Fjern steget». A time outside gets the 2 px `text` edge and «Velg en tid der.»

**Bars** (`lv-bars`). Lambs for each day of the season, in `run`, with the day under them. Over ten days they stand closer and fewer have their day.

**Undo bar** (`lv-undo`, only in `pocs/fodselsuret` so far; Lammevakt has the strip). Says what was saved and when, only after the server
answered, in a fixed place above the buttons. No «er du sikker?». An undo that
did not get through, or that the server refused, makes it dashed and without
the check (`lv-undo lv-undo-failed`): «er ikke angret.» with «Prøv igjen», or
with the reason and only «Forkast».

**Marks** (`lv-marks`). «Måtte hjelpe» and «Lam født nå» lowest on the page, over the tabs, 1 : 1.15. The strip above them says
«Lam født 03:12» at once, with «Lagrer» in `muted`, then with a white tick and «Angre» in its place. A mark that is not stored has no tick, and a dashed
edge (`lv-slip lv-failed`): «Lam født 03:12 er ikke lagret.» So has one that is not taken back: «Lam født 03:12 er ikke angret.», with «Prøv igjen».
A word that waits is dimmed (`aria-busy`). Taken back, the strip goes. Until a tap works the buttons have no surface and `muted` words.
In the ten minutes the words are «Måtte hjelpe» and «Lam født», with the time of the picture under each, 14/400, `muted`, and the strip has seconds
too: «Lam født 02:24:15».

**Who is let in** (`lv-middle`, `lv-name`, `ac-`). A page with one thing to do has it in the middle and the buttons at the bottom. The number that
two phones compare is 48 px, a QR code is black on a white glass. A person is a round first letter, the name, and when they joined. One who is removed stays in
the list for a day, dimmed, with «Angre»; one who could not be removed yet has a dashed frame.

**On its side** (landscape, at most 480 px high and at least 560 wide). A page with a picture has it on the left, whole, and the number, the
hours and the buttons on the right. The tabs have their icon and word side by side.

**Not saved** (`lv-unsaved`, only in `pocs/fodselsuret` so far). A dashed frame: what was not saved, its time, and
that no clock is running, or since when the old one runs. «Prøv igjen» keeps
the time of the first tap. A step the server refuses has the reason instead of
the clock, and only «Forkast». Not amber. A step's frame stands under its steps, a
start's in its own card where its limit puts it, and a refused one under the
«ferdig» line when the lambing is finished. «Ingen kontakt siden 03:12»
stands in the bottom bar. The end of the list always keeps room for it, so no
button moves.

**Alert.** The first line must work half asleep: who, the number, the limit.
«Søye 2417: 10 min igjen til 2 timer», then «Pressveer i 1 t 50 min. Grense
2–3 timer.» The 3-hour alert counts past 2 hours, so it has its own words:
«Søye 2417: pressveer i 3 timer».
By the earliest time of a lamb seen between two pictures: «Lamming 03:14: kan ha gått 1 time», «Lam 1 kom 03:13–03:14. Grense 1 time mellom lam.» To the next person: «Ola har ikke svart på 5 min.» When it
can't look: «Leter ikke etter lam siden 01:20», «Bildene kommer, men blir ikke sett på.» A name over 12 characters is cut, and a number at its end is kept: «Kystsa…12417».
When pictures stop: «Ingen bilder siden 02:34», «Grense 10 min uten bilder.» When they are back: «Bildene er tilbake», «Borte i 37 min,
02:34–03:11.» On a phone that gets none «Fjøset» says so: «Denne telefonen får ingen varsler». From 20 hours on the start has its date: «Borte i 52 t 9 min, siden 4. april 20:08.» The test: «Prøvevarsel», «Varsler når fram
til denne telefonen.»

**Tabs** (`lv-tabs`). Fjøset, Natta, Fødsler, Gården. For Lammevakt only: another POC has no tabs, and no tab stands there for what does not
exist yet.

Icons are 2 px strokes on a 24 px grid, always beside a word. Alerts on is a bell, alerts off a slashed bell, never amber:
`M6 16v-5.5a6 6 0 0 1 12 0V16l1.8 2H4.2z M10 21.5h4` and
`M9 5.3a6 6 0 0 1 9 5.2V14 M6 9.5V16l-1.8 2H17 M10 21.5h4 M3.5 4l17 17`. The three sight
shapes are used for nothing else.

## Motion

- A press: scale .98 in .1 s, and springs back in .45 s (`--spring`).
- Pages: in .32 s, back .28 s, between tabs a .16 s fade. A sheet .48 s. All with `--out`, and all can be interrupted.
- A new row holds the `control` tone for 1.6 s. Taps are ignored for 600 ms after a list changes order.
- Only `transform` and `opacity` move, and `filter` in two places: the page that leaves darkens on the way, and a button lightens
  under a mouse. Nothing moves on its own except the edge light.
- **Less motion**: only .12 s fades. The edge light stands still.
- **Less transparency**: `solid` for glass, no blurred copy, no northern light and no edge light.
- **More contrast**: the same, 2 px edges, and `muted` in the colour of `text`.

## Open

- Does the camera send pictures when nothing moves? If not, a calm barn looks
  blind and the blind alert fires falsely. Its limit is a setting on the
  receiver; the numbers from the farm decide whether 10 minutes holds.
- Dark only is untested in daylight.
- Nothing here has been tried on a real phone, or in a barn at night.
- The app icon and the name are proposals.
