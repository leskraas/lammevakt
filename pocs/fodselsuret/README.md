# Fødselsuret

- **Idea**: a timer against the Nortura limits that says how long a lambing has gone on; no machine learning (#4).
- **Job**: 2 (know when it goes wrong).
- **Borrows from**: contraction timer apps.
- **Verdict**: open, 2026-12-22.

The farmer starts a lambing, sees how long is left to the straining limit, logs «Vannblære», which starts the
30-minute clock instead, and each «Lam født», which starts the 1-hour clock again, and ends it.
Every phone with the farm's code shows the same lambings.

Which clock runs, since when and against which limit is decided in one place, `runningClock` in `src/clock.ts`: the
last step logged.

A start or step that isn't saved says so in the list, and «Prøv igjen» sends it with the time of the first tap. These taps
live in `src/unsaved.ts`, outside the list, until the page is reloaded. After a second try at once, nothing is sent again
by itself while the lambing goes on.

A step the server refuses for good comes back with the lambing's last step as the reason, and the page puts it into words.
It stays until «Forkast», or can be tried again once the step it was refused for is undone or has a new time that leaves
room for it. When a lambing with an unsaved step is no longer ongoing, it is finished or its start is undone. A step that the
finished lambing has was saved. Any other the page sends once more by itself to learn why it is refused. Such a lambing takes
no more steps, so only the answer is new, unless the other phone undoes «Ferdig» just then: the step is then saved, with its
first time.

After each change a bar names what was saved, with «Angre», which takes back that step and only while it is the last one. The
bar goes at the next tap on a step or a start, or an undo on another lambing's page. An undone step moves from the table `step`
to `undone_step`, so the same tap sent again never brings it back, a «Ferdig» neither. The bar follows the list: a step that is
gone from its lambing is undone, whatever was answered. An undo the server refuses stays with its reason until «Forkast»
(`src/Undo.tsx`).

The list comes with every finished lambing in the same answer: one season at one farm is small enough for that. «Ferdige»,
`/ferdige`, shows them (`src/Ended.tsx`), the last one finished first. A finished lambing's page has the number of lambs and how long it took in
the clock's place, and no time can be changed there. «Angre «Ferdig»» makes it ongoing again, also an old one.

«Endre» opens one lambing's page, `/fodsel/<id>`: its clock, each step with its time, and «Angre» for the last step, also when
the bar is gone. `src/Lambings.tsx` draws the list, «Ferdige» and the page (`src/LambingPage.tsx`) from the same state, and the
routes under `src/routes/_farm.tsx` only hold the addresses, so moving between them asks the server nothing.

Each step there has «Endre tid», and the last step's form is open from the start (`src/TimeForm.tsx`). A step can be set from the
step before it to the step after it, or to now, by the whole minute. The page works that out in `src/clock.ts` (`allowedTimes`,
`nearestTime`), and the action `set_time` checks it again against the steps as they are when it saves. A new time that isn't
saved lives with the other taps in `src/unsaved.ts`: it stays in its form with «Prøv igjen», or as a message when the form is
closed. Once the steps no longer allow it, it has the allowed times and only «Forkast».

Every change goes through `runAction` in `src/actions.server.ts` and leaves a row in the table `action_log`: the
action, who acted, the lambing and the time (ADR 0005). No screen shows the log.

`pnpm install --frozen-lockfile && pnpm dev` opens it on <http://127.0.0.1:4111> with the made-up code
`lam-eksempel` and a database in memory (`DATABASE_URL=memory`). `pnpm check` builds it and drives the flow in a phone-sized browser, which
`pnpm exec playwright install chromium` fetches once. How to drive it by hand:
`docs/agents/verify/features/fodselsuret.md`.

In production it needs `FARM_CODE`, at least 10 characters, and `DATABASE_URL`, a Neon Postgres database, where
it makes its own tables. Without them the app says «Ingen kontakt.» and the server's log says why. A new `FARM_CODE` or a new `DATABASE_URL` signs every phone out.

The tenth wrong code within 10 minutes makes every try refused for 10 minutes, the right code too: one count for the whole
farm, in the database (`src/tries.server.ts`). A phone already let in notices nothing. What such a phone keeps is made from
the code and the database's address, so a stranger can't try codes as logins, past the count.
To let everyone try again at once: `update code_tries set wrong = '{}', refused_until = null`.

**When it is shut.** The births are in Lammevakt (#202). `MOVED_TO`, Lammevakt's address such as `https://lammevakt.example.no`, leads
every page on to «Fødsler» there, and everything else is answered with 410, so no tap is stored. Take it out again, and it works as
before. Without it nothing changes.
