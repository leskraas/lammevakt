# Web guidance

When the settings carry `web-guidance` (a package at an exact version, such as
`modern-web-guidance@1.0.0`), a task that writes or judges HTML, CSS or
client-side JavaScript checks current platform practice before trusting its
memory: dialogs and popovers, anchor positioning, container queries, view
transitions, scroll-driven motion, forms and autofill, Core Web Vitals.

Run it exactly as pinned (the project's rules allow only an exact version):

```sh
npx -y <web-guidance> search "<what the change does, in a few words>"
npx -y <web-guidance> retrieve "<id>[,<id>...]"
```

Write a long guide to a file and read the file. When the network refuses the
package, note it in the result and go on without it.

1. **Search** once per UI problem the change solves (a sheet, a list that
   loads, a form), by what it does, not how. Done when each has a fitting
   guide, or none fits.
2. **Follow** the fitting guides: their modern pattern, and the fallback they
   require for what isn't Baseline widely available, unless `AGENTS.md` sets a
   browser policy, which wins. The spec, the design system and the phase's bar
   win over a guide. Done when the code, variant or finding follows each guide
   or says why not.
3. **Record**, for the PR body or the finding: one line per guide that shaped
   the work, `<id>`: what it changed and the pitfall it avoided. When none
   applied, one line naming the topics checked.

A review or scan holds a change to the guides only for a real defect (a
dialog without focus return, a layout shift, a missing fallback), never for
mere difference in style.
