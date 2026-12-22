# Tickets for #1, in order

Numbers count from 1.

---

# 1. Fjøsopptakeren: the receiver takes the camera's pictures by FTP

Estimate: about 350 lines. Waits for: nothing.

## Problem

The camera at the first farm sits behind a 4G router nobody can reach from outside, but it can send pictures out by plain FTP (ADR 0003). Today there is nothing on our side to send them to.

## Acceptance criteria

- [ ] A picture uploaded in passive mode with a camera's account is stored under that camera with the time the receiver got it, whatever time or folder the camera put in the name.
- [ ] Asked with the app's key, the receiver gives the newest picture of a camera and its time; when the camera has sent nothing yet, it says so instead of failing.
- [ ] Restarting the receiver loses no stored picture and no camera account.
- [ ] **Quality:** an FTP account can only upload: listing, downloading, deleting and renaming are refused, and an upload aimed outside its own folder is refused.
- [ ] **Quality:** a request without the app's key gets no picture and no list; a file over 5 MB, a file that is not a JPEG, and more than 60 files in a minute from one account are not stored, and each leaves a log line naming the camera and the reason but no password.

## Scope

The receiver as a program of our own with `pyftpdlib`, in `pocs/fjosopptakeren/`, storing pictures on its own disk and answering the app over HTTP with a shared key. The camera accounts are settings on the machine, never in the repo. Tests use generated images. The first `check` script for the POC, so `scripts/check-pocs.sh` runs it; the POC's README in the form `pocs/README.md` asks for; and a new ADR for where pictures live (the decision on #1).

**No screen:** there is nothing to draw in this ticket.

**Out of scope:** the farmer's page, putting the receiver online, FTPS, deleting old pictures.

---

# 2. Fjøsopptakeren: the farmer sees the latest picture on the phone

Estimate: about 380 lines. Waits for: 1.

## Problem

The farmer needs to see at a glance what the barn looks like now, and how old that picture is. A picture without its age gives false calm when the camera has stopped.

## Acceptance criteria

- [ ] The page shows the camera's newest picture and when it arrived, both as a clock time and as an age («for 8 sekunder siden»).
- [ ] While the page is open, a new picture replaces the old one within 15 seconds without a reload.
- [ ] When the newest picture is more than 10 minutes old, the page says clearly that no pictures are coming in, and since when.
- [ ] Before the first picture has arrived, and when the receiver does not answer within 5 seconds, the page says so in plain Norwegian instead of showing an empty or broken page.
- [ ] **Quality:** the page works at 390 px width with no sideways scrolling, and axe finds no serious or critical problem on it.

## Scope

The TanStack Start app for the POC with this one page, in Norwegian, times in Norwegian time. It also carries the test foundation from #6: a test runner, Playwright with Chromium at an exact version, one test on a phone viewport that uploads a generated picture by FTP to a local receiver and finds it on the page, and the guide in `docs/agents/verify/` for how QA starts and drives the POC. The PR closes #6.

**Out of scope:** the access code (the next ticket; the app is not put online before it), the timeline, alerts.

---

# 3. Fjøsopptakeren: only the farmer gets in, and the app can go online

Estimate: about 220 lines. Waits for: 2.

## Problem

Pictures from the barn are personal data when people are in them. Before the page is put on the internet, only the farmer and the owner may open it.

## Acceptance criteria

- [ ] Opening any address in the app without having given the farm's access code («adgangskode») shows only the page that asks for it.
- [ ] The right code opens the page asked for, and the phone is still let in 90 days later without typing it again; this also works in the app opened from the home screen.
- [ ] A wrong code says so in Norwegian and lets nobody in; after 10 wrong codes in 10 minutes, further tries are refused for a while.
- [ ] **Quality:** the address of a picture, opened without the code, gives no picture; neither the code nor the receiver's key is found in anything sent to the browser or in a log.

## Scope

One access code for the whole farm, kept as a setting outside the repo; changing it logs every phone out. Every address is closed by default, so pages added later are covered. The app gets its name and icon for the home screen. The README says which settings the owner enters in Vercel; creating the project and entering the values is the owner's step.

**Out of scope:** user accounts, roles, a forgotten-code flow.

---

# 4. Fjøsopptakeren: a recipe that puts the receiver online, and the camera guide

Estimate: about 210 lines. Waits for: 1.

## Problem

The question this POC asks can only be answered with the receiver on the internet and the real camera pointed at it. The owner must be able to set up the machine, and the camera settings must be done right the first time at the farm.

## Acceptance criteria

- [ ] Following the written steps on a clean Ubuntu machine (QA uses a container) gives a running receiver that accepts a picture by FTP in passive mode from outside that machine, addressed by host name.
- [ ] When the receiver is killed, or the machine restarts, it takes pictures again within a minute, and earlier pictures are still there.
- [ ] Following the steps, a person adds a camera account and changes its password without changing code, and the old password is refused.
- [ ] A guide in Norwegian takes the farmer through the camera's FTP, snapshot, motion area and memory card settings, says which steps are taken from the manual and unchecked on this camera, and never asks for the camera's own password.
- [ ] **Quality:** the app reaches the receiver only over HTTPS, and the recipe opens no other ports than FTP with its passive range, HTTPS (with port 80 for its certificate) and the owner's own access.

## Scope

The recipe for a small always-on Linux machine (Oracle Cloud Always Free first, ADR 0002), usable on any VPS, with a host name so the machine can be swapped without a visit to the farm. The camera guide builds on «Kameraoppsett for Mads» in #1. Creating the Oracle account, the machine, the host name and the keys are the owner's steps.

**No screen:** there is nothing to draw in this ticket.

**Out of scope:** creating any account or machine, automatic deploys, monitoring from a third party.

---

# 5. Fjøsopptakeren: the timeline of the last 24 hours

Estimate: about 280 lines. Waits for: 2.

## Problem

In the morning the farmer and the owner need to see what happened through the night, and where the pictures were missing. One picture every few seconds is up to 17,000 a day, far too many to scroll through.

## Acceptance criteria

- [ ] The timeline shows the last 24 hours, newest first, with one picture for each ten minutes that has any, and its time.
- [ ] Every stretch of more than 10 minutes without pictures shows as a gap with its start, end and length.
- [ ] Tapping a picture opens those ten minutes, where every picture can be stepped through, each with its time to the second.
- [ ] **Quality:** with a day of 17,280 pictures, opening the timeline loads only the pictures near the visible part of the screen, not all 144.

## Scope

The timeline page and the list of pictures in a period that the receiver must give for it. Norwegian text, Norwegian time.

**Out of scope:** marks, searching further back than 24 hours, playing the pictures as a film.

---

# 6. Fjøsopptakeren: the farmer marks «Lam født nå» and «Måtte hjelpe»

Estimate: about 370 lines. Waits for: 5.

## Problem

Detection in POC 2 (#3) can only be measured against moments somebody has marked. The farmer has seconds for it, in the middle of the night, and often finds the lamb some time after it was born.

## Acceptance criteria

- [ ] One tap on «Lam født nå» or «Måtte hjelpe» on the front page stores a mark with that kind and the time now, and the page confirms it with the time.
- [ ] From a picture opened in the timeline, the same two buttons store the mark at that picture's time.
- [ ] A mark can be taken back with «Angre» right after it is made, and removed later from the list of marks.
- [ ] The list of marks shows every mark, newest first, and opening one shows the pictures from 10 minutes before to 10 minutes after; when there are none, it says so.
- [ ] **Quality:** when a mark cannot be stored, the page says so and keeps the button ready for a new try; a double tap stores one mark, not two.

## Scope

Marks in Neon Postgres (ADR 0002), with the database set up for the POC and a local one for tests and QA. A mark holds its camera, kind, moment and when it was made. Creating the Neon project is the owner's step.

**Out of scope:** notes on a mark, which ewe it was, exporting marks for training.

---

# 7. Fjøsopptakeren: a blind alert when pictures stop coming

Estimate: about 370 lines. Waits for: 3, 6.

## Problem

Silence must never mean that the system is blind (job 3). If the camera, the power or the 4G goes down at night, the farmer has to be told, or goes back to the hourly check.

## Acceptance criteria

- [ ] In the app on the home screen, the farmer turns alerts on with one button, sees whether they are on, and can send a test alert to that phone.
- [ ] When a camera that has sent pictures has sent none for 10 minutes, each phone with alerts on is sent one blind alert within a minute, saying since when; it is not repeated while the camera stays silent.
- [ ] When pictures come again, each phone is sent one message saying so, with how long they were gone.
- [ ] Tapping the alert opens the page with the last picture and its time.
- [ ] **Quality:** when the app or a push service does not answer, the alert is tried again until it is delivered or pictures are back; a phone that has removed the app is dropped without stopping alerts to the others.

## Scope

The receiver, which is always on, watches for silence and asks the app to send the alert by web push. The 10 minutes are a setting, so QA can shorten them. On an iPhone, the page explains that alerts need the app on the home screen (iOS 16.4 or newer). QA checks what is sent and shown with a local push receiver; arrival on the farmer's iPhone belongs to the run at the first farm.

**Out of scope:** waking a phone on silent or in sleep mode, black or fogged pictures, and an alert when the receiver itself is down (the page then says it gets no answer).

---

# 8. Fjøsopptakeren: the page with the numbers the POC must answer

Estimate: about 230 lines. Waits for: 2.

## Problem

The owner needs measured numbers to give a verdict: how often pictures arrive, how much 4G data they use, and how large the gaps are at night. Everything so far is an estimate.

## Acceptance criteria

- [ ] For each of the last 7 days the page shows pictures per hour, average interval, largest gap with its start and length, average picture size and MB per day.
- [ ] The largest gap at night (22:00–06:00 Norwegian time) is shown on its own.
- [ ] With a known set of uploaded pictures, every number matches what is worked out by hand from that set, a gap still going on included.
- [ ] A day without pictures says so instead of showing zeros or an average; today is labelled as not finished.

## Scope

One page in Norwegian, computed from the pictures the receiver has stored, with no number that is not measured.

**Out of scope:** graphs, export, numbers for more than 7 days, judging picture quality.

---

# 9. Fjøsopptakeren: pictures are deleted after 30 days, except around marks

Estimate: about 160 lines. Waits for: 6.

## Problem

One picture every five seconds is estimated at 3.5 GB a day, so the free 200 GB disk fills in about two months. Pictures with people in them should not be kept longer than needed either. The pictures around a mark are the answer key for POC 2 (#3) and must survive.

## Acceptance criteria

- [ ] Every day, pictures older than 30 days are deleted from the disk, and can no longer be opened in the app.
- [ ] Pictures from one hour before to one hour after a mark are kept.
- [ ] **Quality:** when the marks cannot be fetched, nothing is deleted that day, and a log line says so.
- [ ] **Quality:** each clean-up leaves a log line with how many pictures were deleted, how many were kept because of marks, and how much disk is free.

## Scope

A daily clean-up in the receiver, which asks the app for the marks before it deletes. The number of days is a setting.

**No screen:** there is nothing to draw in this ticket.

**Out of scope:** backups, moving marked pictures elsewhere, deleting marks.
