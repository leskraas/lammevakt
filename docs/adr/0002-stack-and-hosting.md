# Stack and hosting: a TanStack Start app on Vercel, our own FTP receiver on a free VM

Status: Accepted · 2026-12-21 (the owner) · narrowed by ADR 0004 (the receiver keeps the pictures and the app asks for them) and ADR 0014 (Pushover before the phone call)

## Context

The camera sends pictures out by FTP (ADR 0003). FTP needs a machine on the
internet that is always on, with open TCP ports (21 and a passive range).
Vercel's serverless functions cannot take FTP. The owner wants no cost for the
pilot and a receiver we build ourselves. The first farmer uses an iPhone; a
native app needs Apple's Developer Program (US$99 a year), while web push to
a home-screen web app works from iOS 16.4 without it. Analysis:
[docs/ideer/lammevakt/](https://github.com/leskraas/personal-wiki/blob/main/docs/ideer/lammevakt/README.md), sections "Varsler uten å betale Apple"
and "Piloten hos Mads, uten maskinvare"; options in
[poc-1-fjosopptakeren.md](https://github.com/leskraas/personal-wiki/blob/main/docs/ideer/lammevakt/poc-1-fjosopptakeren.md).

## Decision

- **App:** each POC is a TanStack Start app (React, TanStack Router, Vite) on
  Vercel Hobby, with Neon Postgres on the free tier when it keeps data, as in
  M8 (M8 ADR 0002, 0003). Packages get exact versions.
- **Phone:** a web app on the home screen with web push. No native app.
- **FTP receiver:** our own small program (an FTP library such as
  `pyftpdlib` or `ftp-srv`, both MIT), one upload-only account per camera,
  on a free always-on VM (Oracle Cloud "Always Free" first). It stores each
  picture and tells the app a new one has arrived.
- **Night alarm:** a phone call that repeats until answered is the planned
  wake-up for "lambing now" at night; a later ADR picks the service.

## Consequences

- The owner creates the Oracle, Vercel and Neon accounts and keys; no agent
  creates accounts, projects or keys.
- The receiver is plain code with no vendor lock: if Oracle reclaims or limits
  the VM, the same program moves to a paid VPS (a few euros a month) without
  any change at the farm, as long as cameras use a host name, not an IP.
- Foscam has plain FTP only: passwords and pictures travel unencrypted, so
  each account can only write its own folder, and passwords can be rotated.
- Vercel Hobby is for non-commercial use: when Lammevakt has paying farmers,
  hosting moves to a paid plan.
- Live video later goes through the farmer's router (a VPN client, or our own
  relay on routers that run software, such as Teltonika or OpenWrt), with a
  self-hosted WireGuard or Headscale server on the same VM. Not in the pilot.
- The free tiers' terms and limits were not checked on 2026-12-21; check them
  when the accounts are created.
