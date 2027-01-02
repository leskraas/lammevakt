# Kameraoppsett: få Foscam SD4 til å sende bilder

**La appen prøve først.** Stå i fjøset med mobilen på samme nett som kameraet, og trykk
«Koble til kamera», så «Let etter kameraet». Da setter appen steg 2 til 4 med ett trykk.
Valget mellom mennesker og bevegelse i Foscam-appen (steg 3) må du fortsatt gjøre selv.
Den skriver over det kameraet hadde fra før, og kan ikke stille det tilbake. Det er ikke prøvd på et ekte SD4.
Går det ikke, følg stegene her. Appen har dem også, ett om gangen og med «Kopier»: «Bruk en PC».

For deg som har et **Foscam SD4** i fjøset. Du trenger ikke noe nytt utstyr, men du
trenger en PC på nettet i fjøset og Foscam-appen på telefonen.

**Vi spør aldri om passordet til kameraet eller til Foscam-kontoen din.** Ikke
send det til oss, heller ikke hvis noen ber om det. Passordet i steg 2 er et annet:
det får du av oss, og det kan bare brukes til å sende bilder til oss.

**Ingen av stegene er prøvd på et ekte SD4 ennå.** De som er merket **[manual]**, er
hentet fra Foscams manual, som gjelder flere modeller, også SD4. De som er merket
**[oss]**, er vårt eget råd. Navnene kan være litt annerledes hos deg. Finner du ikke
et valg, hopp over det, ta et bilde av skjermen og send det til oss. Pass på at ingen
passord vises.

## Før du begynner

- Du har fått tre ting av oss: **servernavn**, **brukernavn** og **passord**.
- Sjekk hvor mye data 4G-abonnementet har. Vi anbefaler et bilde hvert 15. sekund,
  som kan bli rundt **2 GB i døgnet**, eller 60 GB på 30 dager. Har du mindre, si fra
  før du går videre [oss]. Se [Hvor mye data](#hvor-mye-data) nederst.
- Åpne PC-programmet **FoscamVMS**. Har du det ikke, hent det på `foscam.com/vms` og
  legg til kameraet med **Add Device** [manual].
- Programmet kan spørre om du vil lage en konto (**Create Account**). Den gjelder bare
  på PC-en. Du kan lage en, eller trykke **Cancel** [manual].
- Når du legger til kameraet, spør programmet om brukernavn og passord. Det er kameraets
  eget, ikke det du fikk av oss [manual]. Skriv det bare der, ikke send det til oss.
- Finn kameraet i **Device List** til venstre. Trykk på det lille ikonet med tre streker
  under navnet, og så **Setup**. Da kommer **Device Settings** [manual]. Når det står
  **Device Settings** under, er det her.
- Ta bilde av det som står der fra før, så du kan stille det tilbake [oss].

## 1. Posisjon: hele bingen i bildet

SD4 kan snu seg og zoome. Snur noen det, er bingen ute av bildet, og vi ser ikke søyene.
Kameraet kan fortsatt sende bilder til oss av det det ser i stedet, også av folk. Gjør
derfor dette først: området i steg 3 tegnes i det bildet du velger her.

1. Åpne kameraet i FoscamVMS. Snu det med pilene [manual].
2. Zoom med **+** og **−** ved **Focus**, som er den optiske zoomen på SD4 [manual].
   Skjer det ingenting, bruk **Zoom** [oss]. Hele bingen skal synes, med litt gulv
   rundt [oss].
3. Ved **Preset**: trykk **+**, skriv navnet `binge` og trykk **OK** [manual]. Navnet
   kan ikke ha spesialtegn [manual].
4. Prøv den: snu og zoom kameraet bort, velg `binge` i lista og trykk ▶ ved
   **Preset**. Hele bingen skal komme tilbake [oss]. Manualen sier ikke om zoomen
   lagres. Kommer den ikke tilbake, si fra til oss.
5. **Device Settings → PTZ → PTZ parameters**: under **Start-up option**, velg
   **Go to preset position**, velg `binge` og trykk **Save** [manual]. Da går kameraet
   tilbake dit når det starter på nytt, for eksempel etter strømbrudd.
6. Ikke start **Cruise** [oss]. Da snur kameraet seg hele tiden. Går det allerede,
   trykk ■ ved **Cruise** [manual].

Si dette til alle som bruker kameraet [oss]: Har du snudd det, sett det tilbake med en
gang. Det kan sende bilder til oss imens.

- **På PC-en**, i FoscamVMS: velg `binge` ved **Preset** og trykk ▶ [manual].
- **På telefonen**: manualen viser ingen knapp for det. Start kameraet på nytt med
  **Reboot Camera** i innstillingene til kameraet [manual]. Da skal det gå tilbake til
  `binge` av seg selv, hvis steg 5 over er gjort [oss].

## 2. FTP: hvor bildene skal

**Device Settings → Network → FTP** [manual]

| Felt | Skriv |
| --- | --- |
| FTP server | `ftp://` og så servernavnet fra oss, for eksempel `ftp://fjos.example.no` |
| Port | `21` |
| Mode | `PASV` |
| Username | brukernavnet fra oss |
| Password | passordet fra oss, ikke kameraets eget |

Feltene er fra manualen, verdiene er våre [oss]. Står **Mode** på **Port**, bytt til
**PASV**: med **Port** kommer bildene trolig ikke fram.

Trykk **Save**, så **Test** [manual]. Feiler testen, se steg 5.

Manualen sier at serveren kan ligge på internett, men eksemplene viser bare tall, ikke
et navn. Godtar ikke kameraet navnet, stopp her og si fra til oss [oss].

## 3. Bevegelse: slå av menneskesøk, slå på bevegelse

Kameraet kan se etter mennesker **eller** etter bevegelse, ikke begge deler. Fra
fabrikken ser det etter mennesker [manual]. Da kan det hende at sauene ikke gir noen
bilder. Derfor må du bytte før du går til steg 4.

Etter byttet varsler ikke kameraet om mennesker lenger. Bruker du det som alarm, eller
bruker du opptak ved bevegelse, si fra til oss før du går videre [oss].

**I Foscam-appen på telefonen:**

1. Åpne kameraet med **Live**, trykk **More Function** og så **Motion Detection**
   [manual].
2. Bryteren øverst skal være på. Er den av, slå den på [manual].
3. Er **Device-side Human Detection** valgt, trykk på **Motion detection** under, så
   haken flytter seg dit [manual]. I teksten i manualen heter valget bare **Human
   Detection**.

**På PC-en: Device Settings → Detector → Motion Detection** [manual]

1. Sett **Detection switch** til **On** [manual].
2. Trykk **Set detection area** og tegn området [manual]. Dekk hele bingen der søyene
   ligger, og hold porten og gangen utenfor [oss].
3. Sett **Sensitivity** til **High** [oss]. Da er sjansen større for bilder også når
   søyene er rolige.
4. Sett **Trigger interval** til **5s**, det laveste [oss]. Manualen sier ikke om et
   høyt tall gjør at bildene kommer sjeldnere.
5. Sett **Snap interval** til **5s**, det høyeste [oss]. Sender kameraet egne bilder
   ved bevegelse, blir det færrest mulig av dem.
6. Under **Action**: slå av **Camera sound**, **PC sound**, **Record** og
   **Take snapshot** [oss]. Lyden kan skremme dyra, bildene styres i steg 4, og
   **Record** kan sende video til oss, som vi ikke tar imot.
7. Slå av **Send email** og **Push message to the Phone** også, hvis du ikke bruker
   dem fra før [oss]. Ellers kan kameraet varsle deg mange ganger hver natt.
8. Under **Schedule**: trykk **All**, øverst til venstre, så alt blir rødt [manual].
   Uten område og tidsplan skjer det ingenting [manual].
9. Trykk **Save** [manual].

**På PC-en: Device Settings → Detector → Sound Detection** [manual]

Kameraet kan også reagere på lyd, og kan da sende egne bilder og video [manual]. Er det
på, kan breking eller folk som prater i fjøset være nok.

- **Bruker du ikke lydvarsling**: sett **Detection switch** til **Off** og trykk
  **Save** [oss].
- **Bruker du lydvarsling fra før**: la den stå på, men slå av **Record** og
  **Take snapshot** her også. Trykk **Save**, og si fra til oss [oss].

Se i appen igjen at haken fortsatt står på **Motion detection** [oss].

## 4. Snapshot: et bilde hvert 15. sekund

**Device Settings → Video → Snapshot** [manual]

1. Sett **Manual snap quality** til **Medium** [oss]. **High** kan gi større bilder og
   bruke mer data.
2. **Pictures save to**: **FTP** [manual].
3. Slå på **Enable timing to capture** [manual].
4. **Capture interval**: `15` [oss]. Kameraet tar tall fra 5 og oppover [manual].
5. Under **Schedule**: trykk **All**, så alt blir rødt [manual].
6. Trykk **Save** [manual].

Manualen sier at kameraet tar bilder når noe rører seg i området, også her [manual].
Bildene kan altså stoppe når søyene ligger helt stille.

Si fra til familie og avløsere at kameraet tar bilder [oss].

## 5. Se at det virker

1. Start kameraet på nytt: **Device Settings → System → Reboot** [manual]. Se at hele
   bingen er i bildet når det er i gang igjen [oss].
2. Gå gjennom bingen, så noe rører seg, og send oss en melding [oss]. Vi ser etter
   bildet og svarer deg.

| Dette skjer | Prøv dette [oss] |
| --- | --- |
| **Test** feiler | Se etter skrivefeil og mellomrom i servernavn, brukernavn og passord. Sjekk at det står `PASV` og `21`. |
| Testen går bra, men vi ser ingen bilder | Sjekk i appen at **Motion detection** er valgt, ikke **Device-side Human Detection**. Sjekk så at **Detection switch** er på, og at området dekker bingen. |
| Bildet viser noe annet enn bingen | Noen har snudd kameraet. Sett det tilbake til `binge`, se slutten av steg 1. |
| Bildene stopper om natta | Søyene kan ligge helt stille. Si fra til oss, så ser vi på tallene. |
| Du får nytt passord av oss | Bytt det i steg 2. Resten skal stå som før. |

## Hvor mye data

**Dette er et anslag, ikke noe vi har målt** [oss]. Et bilde fra SD4 kan være opptil
2304 x 1536 punkter [manual]. Vi regner med at det er rundt 350 kB med kvaliteten
**Medium**, og at kameraet sender hele døgnet. Ligger søyene stille, kan det bli mindre.
Sender kameraet egne bilder ved bevegelse i tillegg, kan det bli mye mer. Følg med på
databruken de første dagene, og si fra til oss hvis den er høyere enn i tabellen.

| Et bilde hvert | I døgnet | På 30 dager |
| --- | --- | --- |
| 5. sekund | 6 GB | 180 GB |
| 10. sekund | 3 GB | 90 GB |
| **15. sekund** | **2 GB** | **60 GB** |
| 30. sekund | 1 GB | 30 GB |

Vi anbefaler hvert 15. sekund: det er tett nok til å se et nytt lam, og bruker en
tredel av det hvert 5. sekund gjør. Når de første bildene er kommet, ser vi hvor store
de er og sier fra om tallet bør endres. Å se på kameraet i appen bruker data i tillegg.
