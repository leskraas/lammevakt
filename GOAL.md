# lammevakt: goal

Lammevakt (a working name) watches the camera a sheep farmer already has and
alerts them when a ewe is lambing or needs help, so nobody has to check the
camera every hour through the night.

Today the farmer checks the camera on their phone about once an hour through
the lambing season, nights included. Lammevakt takes over that check: it
watches all the time and alerts only when a person is needed. It competes
with the farmer's own hourly check, not with walking to the barn.

## The three jobs

1. **Know a ewe is lambing without checking yourself.** An alert with a
   picture when a lambing has started or a new lamb lies in the pen.
2. **Know when it goes wrong.** Timers against Norwegian guidance (Nortura):
   straining for more than 2–3 hours without the water bag, more than 30
   minutes from water bag to lamb, more than an hour between lambs. The app
   says how long it has gone on; the farmer judges.
3. **Trust the silence.** No alert must mean nothing is happening. When the
   system is blind (no pictures, 4G down, black or fogged image), that is an
   alert of its own, and one glance shows it is alive.

## How we work now: a POC workshop

- Each idea is a small app in `pocs/<name>/`, used at the first farm (Mads,
  a Foscam camera on a 4G router, iPhone), then kept or dropped (ADR 0001).
- Pure software: nothing is installed on the farm. The camera sends pictures
  out to us (ADR 0003).
- One POC in flight at a time, except Fjøsopptakeren and Fødselsuret, which
  may run together (ADR 0001). Lambing at the first farm starts around
  1 April 2027; the first POC should run there in February.
- No number is made up. Demo data is fine and labelled.

## Not now

- Hardware on the farm (an edge box, a router of ours).
- Live video (the farmer's own camera app covers it in version 1).
- Recognising individual ewes in large shared pens.
- Sound, sensors on the animals, outdoor grazing.
- A native iPhone app (a home-screen web app with web push, ADR 0002).

## Background

The analysis and research live in the owner's wiki:
[docs/ideer/lammevakt/](https://github.com/leskraas/personal-wiki/blob/main/docs/ideer/lammevakt/README.md) (lambing signs, camera integration,
market, remote access, cloud APIs). Read it before a spec.
