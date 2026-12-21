---
name: design-audit
description: "Design audit of a running app across its flows: hierarchy, contrast, typography, spacing, consistency, states, flow and mobile, measured where a script can and judged from screenshots against named principles. Use when asked to audit an app's overall design or UX, or whether it follows good design principles."
---

Audits the product as a user meets it, across screens and flows rather than one component. Every finding names the principle it breaks, its **evidence** (a measurement or a screenshot), and the fix in the product's own tokens and components. The report holds only findings with evidence.

For one component's polish use `emil-design-eng`; for worst-case data use `break-ui`; for motion use `review-animations`. This skill calls on them as lenses.

**On an Operate surface** (a screen where the user completes a task: app UI, dashboards, editors, admin, settings, tools; a project's `PRODUCT.md` may say which of its surfaces are), read [references/impeccable/operate.md](references/impeccable/operate.md) and [references/impeccable/craft-floor.md](references/impeccable/craft-floor.md) before you judge it. Judge against them beside the principles. They are adapted from Impeccable under Apache-2.0 ([NOTICE](references/impeccable/NOTICE.md)), and the project's own design system wins over them.

## 1. Scope the flows

Name the flows to audit: the ones you were given, or else the product's main flows from `docs/agents/verify/` (its README and `features/`), or else the routes in the app's router. A flow is a user's task from where they start to where it is done ("add a customer", "approve a timesheet"), with each screen and step on the way.

Done when each flow is a list of steps, each with its route and the action that leads to the next.

## 2. Measure

Start the app as the repo's verify guide or README says. Then, for every route the flows visit, run the audit script with the repo's own Playwright:

```sh
NODE_PATH= node <this skill's base directory>/scripts/audit.mjs \
  --url <route URL> --name <route-name> --out <evidence folder> > /dev/null
```

Its summary goes to `/dev/null` on purpose: don't open the JSON until step 3 tells you to.

It drives Chromium at 390 and 1440 pixels wide, saves a full-page screenshot of each, and writes `<route-name>.json` with what it measured: text contrast against its real background (WCAG), touch targets on mobile, the type scale and colour palette in use, heading order, horizontal overflow, images without alt text, and form fields without labels. A page behind a login needs the verify guide's login first: pass `--storage <file>` with a Playwright storage state.

Done when every route has its JSON and its two screenshots.

## 3. Walk the flows

Drive each flow as a user would, with Playwright, at both widths. Take a screenshot of each step, and of each state a user will meet on the way: empty, loading, error, success. Count the steps and the decisions each flow asks of the user.

Then judge in two passes, so the numbers don't anchor what you see (Impeccable's critique pattern):

1. **Judge first, from the screenshots alone.** Judge every screen against [PRINCIPLES.md](PRINCIPLES.md), one principle at a time, with the screenshots beside you, and on an Operate surface against the two references above. Use the lenses where they fit: `emil-design-eng` for craft, `mobile-native` for the phone, `apple-design` for gestures and motion, `break-ui` for what real data does to a screen. Write each verdict and finding down before you open any JSON from step 2. Done when every principle has a written verdict for every flow.
2. **Then read the measurements and merge.** Open each route's JSON. A measurement that confirms a judged finding becomes its evidence. A measured failure you did not see becomes a finding of its own, resting on the measurement. A judged finding a measurement contradicts (you judged the contrast weak, the script measured 7:1) is dropped, or kept on the screenshot with one line saying why the number misses it. Done when every finding says whether it rests on a measurement (a fact), a screenshot (judgement), or both.

Done when every principle has a verdict for every flow: `holds`, or the findings that break it.

## 4. Report

Write `design-audit.md` in the evidence folder:

1. **Summary**: a table with one row per principle: its verdict across the flows, the worst finding, and its evidence.
2. **Findings**, worst first. Each has a severity (`high`: users fail or misread a task; `medium`: they slow down or doubt; `low`: polish), the principle, where (flow, step, route), the evidence (a measurement from the JSON or a screenshot by file name), and the fix in the product's tokens and components.
3. **What holds**: the principles the product follows well, in one line each, so a fix doesn't undo them.

Give the report to the user, or to the task that asked for it, with the three findings you would fix first.
