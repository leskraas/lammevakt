# Fødselsuret

- **Idea**: a timer against the Nortura limits that says how long a lambing has gone on; no machine learning (#4).
- **Job**: 2 (know when it goes wrong).
- **Borrows from**: contraction timer apps.
- **Verdict**: open, 2026-12-22.

So far the app opens with the farm's code and shows an empty list; no lambing can be started yet.

`pnpm install --frozen-lockfile && pnpm dev` opens it on <http://127.0.0.1:4111> with the made-up code
`lam-eksempel`. `pnpm check` builds it and drives the flow in a phone-sized browser, which
`pnpm exec playwright install chromium` fetches once. How to drive it by hand:
`docs/agents/verify/features/fodselsuret.md`.

In production it needs `FARM_CODE`, at least 10 characters; without one, every page says «Ingen kontakt.»
and the server's log says why. A new `FARM_CODE` signs every phone out.
