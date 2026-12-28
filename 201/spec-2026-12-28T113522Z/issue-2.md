Title: Lammevakt, part two: it finds the lamb, keeps the clock and alerts
Labels: none. The owner adds `agent:build-in-one` to start it.

---

Follows #201, which puts the real pictures, access, the blind alert and «Lam født nå» in production.

Blocked by #201

## Request

The owner, on 2026-12-28, asked for all of Lammevakt in one (#201), and then for production with real pictures as soon as access has passed review. So #201 is day one, and this is the rest of the same plan:

> - Ingen bilder fra fjøset sendes til modellen før både bonden og jeg har sagt ja.
> - Modellen ser og noterer i stillhet på de ekte bildene først. Lammevarsler slås på når prøven i sak 188 er bestått og jeg sier ja. Si fra med tallene når den er det.

## Problem

After day one the farmer sees the barn and is told when the pictures stop, but still has to look for the lamb. The clock is in another app and is started by hand. The farmer needs Lammevakt to find the lamb, start the clock and alert when a person is needed (jobs 1 and 2 in `GOAL.md`), before lambing begins around 1 April 2027.

## What it gathers

| Part | From |
| --- | --- |
| The app finds the lamb, starts the clock and alerts | #188 |
| Fødselsuret in the same app, in the new look | #199 |
| The alert before a Nortura limit is reached | #13 |
| Camera: interval and motion with one tap, «Vis meg skjermen», the receiver's page in the new look | #160, #162, #198 |
| Marks: remove one, its pictures, one without pictures | #151, #152, #153 |
| The rest of the northern light look | #196, #197, and what is left of #181 |
| Framing the picture | #201 |

Their criteria hold unless #201 or this issue says otherwise. **The body of #201 holds here**: its decisions, «How the parts fit», «Framing the picture», «Where this changes the gathered issues», «The silent test», the approved sketch, and its `Design` and `Architecture` sections. Read it first. The sketch is approved there, so no new one is planned.

## Acceptance criteria

QA runs on seed data, a stand-in camera, a scripted model and local stand-ins for the push and emergency services. Lamb alerts are on, except in 4 and 5.

- [ ] **1. The journey.** A farmer who is in sees the barn on «Fjøset». A lamb appears in the pictures, the alert comes with its picture, and a tap on it opens the lambing with its clock running. «Jeg tar den» shows on another person's phone who has taken it.
- [ ] **2. It finds the lamb.** More lambs than before in two looks in a row start one lambing, marked as started by the camera. The next new lamb joins the same lambing, and a lamb that was already there starts nothing. The screen says «Sett av Lammevakt» and between which two pictures the lamb came. No screen gives a time for straining or the water bag that nobody logged.
- [ ] **3. A person has the last word.** «Stemmer ikke» takes back what the camera logged, with «Angre», and the same lamb doesn't come back. The camera can never end a lambing or undo a person's step.
- [ ] **4. Silent until it is good enough.** As delivered, a lamb the app finds gives no alert and starts no clock. «Natta» notes it: «Så et lam 03:14. Varslet ikke.» «Varsler» says that lambs are looked for and not alerted about yet. Only the owner's setting turns lamb alerts on.
- [ ] **5. The silent test.** «Varsler» shows how many lambs were found of those the farmer marked, false alarms a night, and how many lambs and nights that rests on, counted as «The silent test» in #201 says. Time when the app could not look is left out and named. When the bar is first passed, one message with the numbers comes by day, and lamb alerts stay off.
- [ ] **6. A person is told in time.** On every lambing under way an alert comes at each moment in #13. When nobody answers «Jeg tar den» in 5 minutes, the next person on the list is alerted. A new step, «Jeg tar den» or «Ferdig» stops the repeats. With an uncertain start the alert goes by the earliest time the lamb can have come and says «kan ha», and amber waits for the latest.
- [ ] **7. It says when it can't look.** A blind alert of its own comes within 10 minutes when the app can't look for lambs: the model doesn't answer, or the day's cost limit is reached. The blind alert for pictures that stop works as before.
- [ ] **8. Nothing is lost.** Every lambing in Fødselsuret, finished and under way, is in «Fødsler» with the same steps and times, also when the copy is run twice. Fødselsuret's old address then leads to «Fødsler» and takes no new taps. Marks from before stay as they are, nobody is thrown out, and alerts that are on stay on. «Lam født nå» now stores the mark and logs the lamb, and «Angre» takes back both.
- [ ] **9. Camera and marks.** The criteria of #160, #162, #198, #151, #152 and #153 hold in the one app.
- [ ] **10. The right picture.** On the receiver's page `/kamera`, on the camera's own network, the farmer turns and zooms the camera and sees the new picture after each move. «Lagre utsnittet» saves it, and «Tilbake til utsnittet» turns the camera there again. The page says that the zoom may not be saved. A camera that doesn't move leaves the farmer with the steps for doing it on a PC.
- [ ] **11. One app, one look.** All 25 screens of the approved sketch are there with the tabs «Fjøset», «Natta», «Fødsler» and «Gården», and the criteria of #181, #196, #197, #198 and #199 hold. «Natta» plays the night in about 40 seconds from the stored pictures. «Sesongen» counts only what has been stored, also the misses and the false alarms. An empty season says so and shows no example numbers.
- [ ] **12. Quality: Cost.** Without the owner's key and the separate yes to pictures from the barn, nothing is sent to a model. With both, a day never costs more than the limit: the next question is not asked when its highest price would pass it, and a try without an answer counts at that price.
- [ ] **13. Quality: Security.** Every address but the invitation page, `/kamera` and its files answers 401 to a stranger. Tokens are random, stored only as hashes, and in no log. The camera's password goes only to the camera. No page, response, log or commit holds a key or a picture from the barn.
- [ ] **14. Quality: Speed.** «Fjøset» open for an hour and an hour of the app looking for lambs without finding any ask the database nothing. The budgets in `docs/agents/verify/README.md` hold for the pages that exist.
- [ ] **15. Quality: Access.** On every screen, axe finds nothing serious or critical, nothing scrolls sideways at 195, 320, 390 and 1440 px, and text keeps 4.5:1 over an all-white picture.

## Scope

**First version:** on seed data, a lamb is found in the drawn pictures by the app itself, not in the example night. The alert comes with the picture, a tap opens the lambing in «Fødsler» with its clock running, and «Jeg tar den» shows on a second person's phone. The model and the emergency alert are stand-ins that say so.

Everything #201 marks as part two is in. «Se en natt» stays an example, and no longer says that this can't be done yet.

### What must hold

- **The farmer is using day one meanwhile.** Production stays on `main` until this PR has passed the full review and QA. This branch runs on seed data only, never on the farm's database or pictures.
- **As delivered, the model, lamb alerts and the emergency alert are off.** Each is turned on by the owner alone.
- **No picture from the barn goes to a model before both the farmer and the owner have said yes** (ADR 0008's two settings, now on the receiver).
- **The app says what it saw, never more, and only a person ends a lambing** (ADR 0005).

### What only the owner can do

1. Merge, and update the receiver with the script.
2. The farmer's yes and your own, then the model's key with a spending limit on the receiver. The silent test starts here.
3. The account for the emergency alert.
4. Shut Fødselsuret and copy its lambings.
5. In the barn: try the camera commands on the real SD4.
6. Turn lamb alerts on, when the silent test is passed.

**Out of scope:** what #201 leaves out of both parts, and seeing the phases before the lamb. That stays a goal: #201, «The phases before the lamb», says what is needed to try it on real film. Posture is noted in silence meanwhile.

## Tokens

20 million. Tell the owner in the chat at about 15 million, with what is left.
