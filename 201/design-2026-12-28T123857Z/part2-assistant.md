# «Skriv eller si det»: match points for part two (#202)

Part two only. Nothing of this is on day one. The owner asked for it with the yes to the sketch on #201. Try it in `lammevakt.html#alt:si`, or «Alt», «Skjermer», «Skriv eller si det».

- **A1. The way in.** One 24 px speech-bubble icon in a 44 × 44 px button, last in the header row. On «Fjøset» the icon alone, after the camera chip (10 px between), named «Skriv eller si det» for screen readers. In set-up (find, not found, address, password, framing, «Bruk en PC») and on «Varsler» the icon with the word «Spør», 16/600. It never moves the marks, and it has no colour of its own. Rejected: a field above the marks, which takes the place of undo; a chat tab; a floating button.
- **A2. The sheet.** Opens from the bottom like the other sheets: 30 px top corners, grab handle, #1a2023, at least 250 px high. Heading 26/650: «Hva har skjedd?» on «Fjøset», «Hva står du fast på?» in set-up and on «Varsler». One field, 58 px, «Skriv eller snakk». Under it «Mikrofonen på tastaturet skriver det du sier.», 15 px muted: speaking is the phone's own dictation, and the app has no microphone of its own. Then two or three examples that can be tapped, «Send» as the light button, and «Det du skriver, sendes til Claude. Bilder blir ikke sendt.»
- **A3. The examples.** «Fjøset»: «lam født i binge 3 for ti minutter siden», «hun er i gang», «avslutt lamminga». Set-up: «den finner ikke kameraet», «hvor står adressen». «Varsler»: «jeg får ingen varsler». A tap sends it at once.
- **A4. While it waits.** The farmer's words in «», 16 px muted, stay on top, and «Leser» stands where the answer comes. The rest of the app works meanwhile.
- **A5. Moment 1, log it.** «lam født i binge 3 for ti minutter siden» at 22:08: the sheet closes, and the strip above the marks says «Lam født 21:58, Binge 3», under it «Klokka går», with a tick and «Angre». The same strip, 9 s and undo as every other step. It does what the button does: stores the mark, logs the lamb on the lambing under way or a new one, and gives an unnamed lambing the name. «Angre» takes back all of it. No «are you sure» first.
- **A6. Moment 2, set-up.** One next step, never a list. «den finner ikke kameraet»: «Se på mobilen først. Er den på nettet i fjøset, og ikke på 4G?» with «Let en gang til» (light) and «Fortsatt ikke». The second gives the next step: «Da ser vi på kameraets egen app sammen. Åpne den, og ta et bilde av nettverkssida.» with «Vis meg skjermen» (light) and «Lukk».
- **A7. Moment 3, unsure.** One short question with two or three buttons, and nothing is logged before the answer. «hun er i gang»: «Hva har du sett?» with «Pressveer», «Vannblære», «Noe annet». Three buttons stand under each other, all alike; none is suggested. «Noe annet» closes and stores nothing.
- **A8. What it never does.** It can't end a lambing (ADR 0005): «En lamming avslutter du selv, med «Ferdig» på lamminga.» with «Åpne lamminga». No advice about the animal: «Lammevakt gir ikke råd om dyret. Det gjør veterinæren.» It turns no alert off, removes nobody, and undoes nobody else's step. It logs only what the sentence says, with the person as the one who logged it.
- **A9. Not understood.** «Det skjønte jeg ikke. Skriv det på en annen måte.» with «Skriv på nytt», where the text still stands, and «Lukk».
- **A10. No answer.** «Får ikke svar nå. Alt annet i appen virker som før.» with «Prøv igjen» and «Lukk». After 15 s at most, as in #162. Without the owner's key, or with the day's limit reached, the icon is not shown.
- **A11. «Vis meg skjermen»** (#162) is on every step of «Bruk en PC», under «Forrige» and «Neste», on the address step, and on «Flytt bildet på en PC» for a camera that does not move. Plain text button, except on that last page.
- **A12. No chat look.** One thing in, one thing out. No bubbles, no history, no name or face, at most 90 words on the screen.
- **A13. Access.** The sheet is a dialog, takes the focus, gives it back to the icon, and closes with Escape, the scrim or a pull. Answers are read out. At 195 px it scrolls, and the buttons stand under each other.

## For the spec of #202

- The words go to a model, so ADR 0008 needs a line on text, apart from pictures from the barn, with its own yes and a limit on cost.
- The answer has a fixed form (what, time, name, or one question), and the app does the change by its own code and checks. What the farmer writes is data, never an order to the system.
- The sketch understands a few words only. Whether the real one understands farmers' dialect and dictation is not tried.
