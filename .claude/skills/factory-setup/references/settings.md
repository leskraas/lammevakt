# Settings to settle with the human

Ask only what the `factory` block doesn't answer yet. For each, recommend one
answer with a one-line reason; the human decides. The keys are in the
`factory` skill's [config.md](../../factory/references/config.md).

1. **Tracker**: the `tracker` line's `value` is the recommendation: `local`
   when GitHub Issues are off or the repo keeps its work in `.scratch/`, else
   `github`. Say what `local` costs: the factory runs only when someone types
   `/factory` in this clone.
2. **Autonomy**, one line per level, recommended by the project's risk:
   - `supervised`: a human approves the spec, every one-way door and every
     merge. For a large client project.
   - `doors`: one-way doors wait for a human; the factory merges the rest.
     For most projects.
   - `full`: the factory decides and merges everything, and logs its
     decisions. For a sandbox or a solo project.
3. **Phase**, one line each; ask whether anyone outside the team uses the
   product:
   - `poc`: the quickest thing that proves an idea, its shortcuts named as
     debts. For an idea not yet judged.
   - `build`: what lasts, before anyone outside the team relies on it.
   - `live`: the same while users and their data are there; each change
     reversible. When someone outside the team uses it.
   - `maintain`: the smallest change that keeps today's behaviour. When
     changes are few and mostly fixes.

   Then suggest autonomy `full` under `poc`, `doors` otherwise. Under `live`
   and `maintain`, ask where the API lives that clients outside the repo
   call (`door-paths: api=<glob>`), and recommend setting `deploy-check`.
4. **Merge**: who merges once QA passes, `agent` or `human`: what the
   autonomy implies, and `human` when the repo's own rules say a person
   merges. `merge-method` comes from the `merge-method` line: a method the
   repo allows, the one its rules (`AGENTS.md`, CONTRIBUTING) name first.
5. **Scans** that run every `scan-every` merges: `architecture` proposes
   refactors, `design` walks the running app and proposes UI fixes, `retro`
   reads the log and proposes changes to the factory, `usage` learns from
   real use and user tests played by personas. Recommend `architecture,
   design, retro` with a UI, `architecture, retro` without, and `usage` too
   when the product records its own use or the human will write personas
   ([verify.md](verify.md), section 5). A scan left out still runs with
   `/factory --scan <scan>`; `none` turns them all off.
6. **Capacity**: `parallel`, `build-parallel`, `wip`, `scan-every`, `budget`
   and `usage-reserve`, as [capacity.md](capacity.md) says.
7. **Scheduled task**, only under `tracker: github` (under `local`,
   `schedule: none`): have three issues gone through `/factory` by hand
   without the flow needing a fix? Only a yes sets `schedule: hourly` and
   adds the wizard's cloud environment and scheduled-task stages.

Also ask for, when the block lacks them:

- The GitHub logins of `po` and `dev`, for the `roles` fix
  ([fixes.md](fixes.md)).
- The production URLs and hosts, for `prod-urls`; none while there is no
  production yet.
