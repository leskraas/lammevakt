# Kameraoppsett: få kameraet til å sende bilder

For deg som har kameraet i fjøset. Det tar omtrent en halvtime, og du trenger ikke
noe nytt utstyr, bare et minnekort hvis kameraet ikke har et.

**Vi spør aldri om passordet til kameraet eller til Foscam-kontoen din.** Ikke
send det til oss, heller ikke hvis noen ber om det. Passordet under er et annet:
det får du av oss, og det kan bare brukes til å sende bilder til oss.

**Ingen av stegene er prøvd på ditt kamera ennå.** De som er merket
**[manual]**, er hentet fra manualen til Foscam FI9926P. Kameraet ditt kan være en
annen modell, med andre navn på menyene. De som er merket **[oss]**, er vårt eget
råd. Finner du ikke et valg, hopp over det, ta et bilde av skjermen og send det til
oss. Pass på at ingen passord vises.

## Før du begynner

- Du har fått tre ting av oss: **servernavn**, **brukernavn** og **passord**.
- Sjekk hvor mye data 4G-abonnementet har. Et bilde hvert 5. sekund kan bli rundt
  3,5 GB i døgnet. Det er et anslag. Har du mindre, si fra, så velger vi
  lengre mellom bildene.
- Vil du ha video på minnekort: et kort på 64 GB eller mer. Manualen sier både
  32 GB og 128 GB som største kort, så spør oss før du kjøper.
- Logg inn i kameraet slik du pleier, i nettleseren på en PC i fjøsnettet, og åpne
  **Settings**.
- Skriv ned eller ta bilde av det som står der fra før, så du kan stille det tilbake.

## 1. FTP: hvor bildene skal

**Settings → Network → FTP** [manual]

| Felt | Skriv |
| --- | --- |
| FTP server | `ftp://` og så servernavnet fra oss, for eksempel `ftp://fjos.example.no` |
| Port | `21` |
| FTP Mode | `PASV` |
| Username | brukernavnet fra oss |
| Password | passordet fra oss, ikke kameraets eget |

Trykk **Save**, så **Test** [manual]. Feiler testen, se nederst.

Manualen viser et navn i feltet, ikke bare tall. Godtar ikke kameraet ditt navnet,
stopp her og si fra til oss.

## 2. Bevegelse: området over bingen

**Settings → Alarm → Motion Detection** [manual]

Kameraet tar bare bilder når noe rører seg i området du velger, også når det tar
bilder med fast mellomrom [manual]. Derfor er dette steget viktig.

1. Slå på **Enable Motion detection** [manual].
2. Trykk **Set Detection Area**, tegn området og trykk **OK** [manual]. Dekk hele
   bingen der søyene ligger, og hold porten og gangen utenfor [oss].
3. Sett **Sensitivity** til **High** [oss]. Da kommer det bilder også når søyene er rolige.
4. Under **Schedule**: trykk **All**, øverst til venstre, så alt blir rødt [manual].
   Uten område og tidsplan skjer det ingenting [manual].
5. La **Camera Sound**, **PC Sound**, **Take Snapshot** og **Recording** være av
   [oss]. Lyden kan skremme dyra, og bildene og videoen styres i steg 3 og 4.
6. Trykk **Save** [manual].

## 3. Snapshot: et bilde hvert 5. sekund

**Settings → Video → Snapshot** [manual]

1. **Pictures Save To**: **FTP** [manual].
2. Slå på **Enable timing to capture** [manual].
3. **Capture interval**: **5** sekunder [oss]. Det er det laveste i manualen. Tar
   ikke kameraet ditt 5, velg det laveste det tar, og si fra hvilket tall det ble.
4. Velg hele døgnet: trykk **All** under **Schedule**, så alt blir rødt [manual].
5. Trykk **Save** [manual].

## 4. Minnekort: video som blir i kameraet

Videoen går ikke over 4G. Vi henter kortet etter lammetida.

1. Sett inn minnekortet, og start kameraet på nytt etterpå [manual]. Kort på 32 GB eller
   mindre skal være formatert som FAT32, større kort som exFAT [manual].
2. **Settings → Record → Storage Location**: sett **Recording Location** til **SD card**
   og trykk **Save** [manual].
3. **Settings → Record → Schedule Recording** [manual]: slå på, hele døgnet, alle dager [oss].
4. **Record frame**: **8/30** [oss]. **Record full strategy**: skriv over det eldste [oss].
5. **Audio Record**: **no** [oss], så ingen som snakker i fjøset, blir tatt opp med lyd.
6. Trykk **Save** [manual].

Si fra til familie og avløsere at kameraet tar bilder og video.

## 5. Se at det virker

Gå gjennom bingen, så noe rører seg, og send oss en melding. Vi ser etter bildet
og svarer deg.

| Dette skjer | Prøv dette |
| --- | --- |
| **Test** feiler | Se etter skrivefeil og mellomrom i servernavn, brukernavn og passord. Sjekk at det står `PASV` og `21`. |
| Testen går bra, men vi ser ingen bilder | Sjekk at **Enable Motion detection** er på, og at området dekker bingen. |
| Bildene stopper om natta | Søyene kan ligge helt stille. Si fra til oss, så ser vi på tallene. |
| Du får nytt passord av oss | Bytt det i steg 1. Resten skal stå som før. |
