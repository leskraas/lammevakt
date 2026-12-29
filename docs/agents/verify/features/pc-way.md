# Bruk en PC: the steps for FoscamVMS, one at a time

`pocs/fjosopptakeren/src/routes/kamera_.pc.tsx`, at `/kamera/pc`, from «Bruk en PC» at the bottom of «Koble til kamera». Launch as
[newest-picture.md](newest-picture.md) says, with a receiver that has just started.

- **Phone or PC** is the pointer, not the width. A touch context (`hasTouch`, `isMobile`) gets the address to type on the PC, the live status and
  «Vis stegene her»; a desktop context gets step 1. `?steg=1` to `?steg=5` opens a step on either.
- **A new PC** is a fresh context: it gets `/inn`, and step 1 after a yes from a phone that is in ([access.md](access.md)).
- **The steps**: «Steg 1 av 5» position, FTP, motion, snapshot, live status. «Forrige» and «Neste» stand at the bottom edge and never move; the
  first step has «Avbryt» for «Forrige», the last no «Neste» and no «Ferdig». At most 90 words each.
- **«Kopier»**, named «Kopier FTP server» and so on, says «Kopiert» in the same room for 2 seconds, or until another one is copied. Grant `clipboard-read` and `clipboard-write`, and read
  `navigator.clipboard.readText()` back. A browser that refuses gives «Ikke kopiert».
- **The values** in the FTP step: `ftp://` and the host in `RECEIVER_URL` without its port, the receiver's own FTP port, `PASV`, `cam-1` and `qa-password`. Their place is as high before they come, so nothing below moves. Without an answer: «Får ikke kontakt med Lammevakt» and «Prøv igjen».
- **The interval** in step 4: 5, 10, 15 or 30 seconds, 15 from the start. «Capture interval» and the estimate follow it. It is in the address (`hvert=30`), so the other steps and a reload keep it.
- **The last step** is [connect-camera.md](connect-camera.md)'s status. Until the camera has logged in it names the fields to look at, also after a wrong password. In a
  laptop's window (1366 × 625) the status and the two rows end above «Forrige». Upload a
  picture with the phone's page and the PC's both open: it shows on both within 15 seconds.
- **The password** (`qa-password`) is in no answer before the FTP step opens, and that answer has `cache-control: no-store`. The same address for
  one who is not in is an empty `401`. Mask it in a screenshot.
- `pocs/fjosopptakeren/e2e/pc-way.spec.ts` does all of this but «Ikke kopiert».

## Gotchas

- The last step says port `21`, as the farm's receiver has. A local receiver has another port, and the FTP step shows that one.
- The clipboard needs HTTPS or `127.0.0.1`.
