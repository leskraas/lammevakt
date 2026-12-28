# Glossary

- **Farmer** (_bonde_): the person who keeps the sheep and gets the alerts.
  The first farmer is Mads.
- **Ewe** (_søye_): a female sheep. **Lamb** (_lam_): her young.
- **Lambing** (_lamming_): a ewe giving birth, from the first straining to
  the last lamb. **Lambing season** (_lammetida_): the 4–6 weeks in April and
  May when the flock lambs.
- **Pen** (_binge_): the enclosure in the barn a camera watches. One camera
  may see one pen or several.
- **Straining** (_pressveer_): the ewe's contractions as she pushes the lamb
  out. The straining clock starts when the farmer says the lambing has started.
- **Water bag** (_vannblære_): the sac that shows before the first lamb. The
  Nortura limits count from it.
- **Nortura limits** (_Nortura-grensene_): when to help a ewe: straining for
  more than 2–3 hours without the water bag, more than 30 minutes from water
  bag to lamb, more than an hour between lambs. The app says how long it has
  gone on; the farmer judges.
- **Hourly check** (_timesjekken_): the farmer opening the camera app about
  once an hour through the night. What Lammevakt replaces.
- **Alert** (_varsel_): a message that needs the farmer now. Its words are
  enough alone, and a tap opens the picture. A **blind alert** says the system
  cannot see (no pictures, 4G down, black or fogged image), and a message says
  when the pictures are back. A **test alert** (_prøvevarsel_) shows that alerts
  reach this phone.
- **False alarm** (_falsk alarm_): a lamb claimed where there is none. A wrong
  posture or pawing is a wrong answer, not a false alarm.
- **Example night** (_Se en natt_): a made-up night on drawn pictures that shows
  what Lammevakt does. It stores nothing and alerts no phone.
- **Sign of life** (_tegn på liv_): a short status, such as «4 sek siden siste
  bilde», that shows the system is watching without an alert. Never «alt rolig».
- **Gap** (_hull_): the time between two pictures in a row from one camera; the
  time from the last one until now is a gap going on. The limit is 10 minutes.
- **Night** (_natt_): 22:00–06:00 Norwegian time, named by the day it ends:
  «natt til 6. april» begins on the 5th.
- **Silence** (_stillhet_): no alert. Under job 3 it must mean nothing is
  happening, never that the system is blind.
- **Camera** (_kamera_): the farmer's own camera in the barn. We never
  install one.
- **Source** (_kilde_): how pictures reach us from a camera: an FTP upload
  today, later a webhook, e-mail or a vendor cloud (ADR 0003). The rest of
  the system sees only a picture with a camera ID and a time.
- **Picture** (_bilde_): one still from a camera, stored with its camera and
  time. Pictures are personal data: never in the repo.
- **FTP receiver** (_FTP-mottaket_): our own program that takes the camera's
  uploads (ADR 0002). One upload-only account per camera.
- **Mark** (_merking_): the farmer's «Lam født nå», «Lam født» or «Måtte
  hjelpe» on a moment, the time of the tap or of a picture, used as the
  answer key for detection.
- **Person** (_en som er med_): someone who may see the barn, known by a given
  name. Anyone who is in may invite others and remove them.
- **Access** (_tilgang_): what lets one phone, home-screen app or PC in, as one
  person. Removing the person ends all of theirs (ADR 0010).
- **Invitation** (_invitasjon_): a link or QR code that lets one new person in,
  once, within 24 hours.
- **Farm code** (_gårdskode_): the one code that opens Fødselsuret. In Lammevakt
  it lets nobody new in: a phone that got in with it stays in and is asked for a name.
- **Pass**: what lets the open page `/kamera` on the FTP receiver set up the camera
  for 15 minutes, handed over by the app (ADR 0007). It never opens a picture.
- **Action** (_handling_): one named change to a lambing, such as starting it
  or logging a step. Every caller uses the same actions (ADR 0005).
- **Actor** (_utført av_): who ran an action: a person, and later the camera's
  detection or an agent. In Fødselsuret it is the farm (a phone with its code).
- **POC**: a small, self-contained app in `pocs/<name>/` that tests one idea
  for one of the three jobs in `GOAL.md`, kept or dropped after use at the
  first farm (ADR 0001).
- **Verdict**: the owner's keep or drop on a POC, with a date, in its README.
- **First farm** (_pilotgården_): Mads's barn, where every POC runs first.
