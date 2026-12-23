# Rules digest: leskraas/lammevakt#105 (closes #90)

- Head `02619f0748cba42d5ad8a42e73a92978b9d985b0`, base `main` (`47dbb00889922818acb99eddf4e3890a8e4c9733`).
- Diff command, in `/tmp/claude-0/s/764674338050/scratchpad/wt/105-review`: `git diff origin/main...HEAD` (15 files, +299 −60).
- Spec: issue #90, its acceptance criteria, match points (M2, M3, M4, M5, M8, M9, M20, M21) and `## Decisions`. It cites no ADR; the ADRs below are the ones that bear on the files.
- Quotes are verbatim, with line breaks joined, from the head. **[changed by this PR]** marks text the diff itself adds or edits: it is under review, not an independent rule.
- There is no `docs/agents/review.md`, `CODING_STANDARDS.md`, `GLOSSARY.md`, `.claude/skills/` or linter config. `docs/agents/domain.md` says to go on silently when the glossary is missing.
- `design-lint` is not set in any `docs/agents/*.md`, so no design lint ran.

## Process and guard rules

`AGENTS.md`, opening:
> Screens are Norwegian; everything else (code, docs, issues, PRs, commits) is English.

`AGENTS.md`, "Layout":
> `docs/design/`: the design system. Every task that draws or builds a screen reads its `README.md` first.

`AGENTS.md`, "Rules for agents":
> Guard files are `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `GOAL.md` and `docs/agents/factory.md`. Never weaken one to get green, and name every change to one in the PR.

> Never read `.env*`, never use a production URL or key locally.

> Never use `--no-verify` and never force push.

> Never run `npx`, `npm exec`, `pnpm dlx` or `bunx` without an exact version. New dependencies get an exact version.

> GitHub Actions minutes are scarce: run checks locally, and never add a scheduled, matrix or e2e workflow (see `docs/agents/factory.md`).

> Camera credentials and FTP passwords are secrets: never in code, issues, logs or screenshots. Pictures from the barn are personal data when people are in them; keep them out of the repo.

(The diff touches no guard file and no dependency file.)

`docs/agents/factory.md`, "This project's choices":
> **Phase `poc`: quick and bold.** Each POC proves its idea end to end at the first farm, as the quickest thing that shows it working. Shortcuts are `Debt:` lines, the first work when a POC moves to a durable stack.

> Never commit pictures, camera passwords or FTP credentials; tests use generated or clearly labelled sample images.

> **`check`** runs `scripts/check-pocs.sh` (every folder under `pocs/` with a `package.json`; pass a folder name to check one).

`docs/agents/domain.md`, "Flag ADR conflicts":
> If your output contradicts an existing ADR, surface it explicitly rather than silently overriding

`GOAL.md`, "The three jobs" and "How we work now: a POC workshop":
> **Trust the silence.** No alert must mean nothing is happening. When the system is blind (no pictures, 4G down, black or fogged image), that is an alert of its own, and one glance shows it is alive.

> No number is made up. Demo data is fine and labelled.

## ADRs

`docs/adr/0001-a-poc-workshop-one-app-per-idea.md`, "Decision" and "Consequences":
> POCs share no engine. Shared code is extracted only when a second POC needs the same thing.

> Duplicate code across POCs is expected and cheap to delete.

`docs/adr/0002-stack-and-hosting.md`, "Decision":
> **App:** each POC is a TanStack Start app (React, TanStack Router, Vite) on Vercel Hobby, with Neon Postgres on the free tier when it keeps data, as in M8 (M8 ADR 0002, 0003). Packages get exact versions.

`docs/adr/0003-pure-software-cameras-call-out.md`, "Decision" and "Consequences":
> Every source turns into the same thing for the rest of the system: a picture with a camera ID and a time.

> Pictures every 5–15 seconds, not video: enough to see a new lamb or a restless ewe, not contractions.

`docs/adr/0004-pictures-stay-on-the-receiver.md`:
> So the receiver keeps every picture and its time on its own disk, and the app asks it over HTTP, with a shared key, for the newest picture, a period or the numbers.

(ADR 0005, the action registry, covers what changes a lambing. The diff changes none.)

## Design system: `docs/design/README.md`

Opening:
> Design and implement tasks start here. Where this differs from an earlier sketch on an issue, this wins.

> POCs share no code (ADR 0001): copy the tokens and the parts a POC uses into it. Never import from this folder. `screens.html` shows the look, not the scope: the issue's spec decides which screens and fields a POC gets.

"The idea":
> **One number, a few words.** «10 min over 2 timer». The limit is always on the same screen as the number.

> **Say only what we know.** An old picture looks old. What we don't know is dashed or dotted.

> **Amber means a limit is passed**: a Nortura limit, or 10 minutes without a picture. Nothing else is amber. There is no red and no green.

> **Never tell the farmer what to do.** Only the time and the limit.

> **Buttons don't move**, and everything can be undone.

"Words":
> Screens are in Norwegian bokmål, with the terms in `GLOSSARY.md`.

> | 38 min uten bilder | Kameraet er nede | We only know that no pictures arrive |

> Never «hjelp», «ring», «bør» or «skynd deg» in an alert or a status.

> Clock: 03:12. Duration: «45 min», «2 t», «2 t 10 min», whole minutes rounded down. Seconds only for the age of the last picture, under one minute, and for the time of a picture. Date: «6. april».

> At most 90 words on a screen.

"Colour":
> Dark only, because the app is used at night.

> | `edge` | The border of a field, and dashed or dotted shapes for the unknown |

> | `muted` | Second-level text: the limit, the start time |

> | `run` | Filled line: time passed, or time we have seen |

> | `text` | Numbers, names, body text and the focus ring |

> | `past` | A limit is passed. Only this |

> Measured on `bg`: `text` 16.3:1, `past` 10.5:1, `muted` 8.6:1, `edge` 4.3:1.

"Type":
> The phone's own font, always with `font-variant-numeric: tabular-nums`.

> | Body and fields | 17 / 400 | |

> | Facts and captions | 15 / 400 | |

> | Hours, app names | 13 / 400 | |

"Shape and depth":
> One column, 16 px side margin, at most 600 px wide.

> Surfaces have 18 px corners, buttons and fields 12, thumbnails 8.

> Things that belong together share a surface. Never put a surface inside a surface; the dashed frame for an unsaved step is the only exception.

> Touch targets are at least 48 px high, and 56 for buttons used in the barn.

"Parts", **Watch line**:
> A gap is never rounded in our favour, and stays on the line after pictures return. A stroke says that pictures arrived, not that the barn was calm.

"Parts", **24-hour line** **[changed by this PR]**, added whole:
> **24-hour line** (`lv-dayline` with `lv-seen`, `lv-hole`, `lv-blind`, then `lv-ends`). The last 24 hours, oldest on the left, above Natta. Filled: pictures came. Dashed: a gap over 10 minutes, or the time before the camera's first picture. Open amber frame: a gap going on now. The hours 00, 06, 12 and 18 stand under their places. One label with the number of gaps for a screen reader. It can't be tapped.

"Parts", **Camera picture**:
> Never crop it: the ewe may be at the edge.

"Parts", **Night grid** (the class list and the last sentence are **[changed by this PR]**):
> One picture per ten minutes, newest first, three across, grouped by hour with what happened on the right: «1 lam», «1 hull». The small picture is whole in a 3:2 box: another shape gets bars, since the ewe may be at the edge. A gap over 10 minutes is a dashed cell with its length, start and end.

> One going on now stands on top with an amber frame and «06:03–nå» (`lv-gap lv-gapnow`).

"Motion":
> Nothing else moves. With reduced motion there is no scaling or fading.

`docs/design/components.css`, header comment:
> Copy what a POC uses; see README.md.

(This PR changes `lv-seen`, `lv-gap` and the caption part `lv-cap` in `components.css`, and adds `lv-dayline`, `lv-dayline + .lv-ends span` and `lv-gapnow`. M21 of the spec asks for the line and the amber frame to go into the design system.)

`pocs/fjosopptakeren/src/styles.css`, header comment (what the copy changes on purpose; any other difference from `components.css` is not listed):
> Copied from docs/design/tokens.css and components.css: only what this POC uses. Changed on purpose, so do not copy them again: .lv-top and .lv-h2 may wrap, for text at 200 %, .lv-big between the hours and the minutes, .lv-shot has no black behind it and does not slide under the header, so the whole picture shows, .lv-tag sits 12 px down for the same reason, and .lv-btn is always full width and 56 px high and has a busy look, and .lv-bare takes both back and stands with its icon over the margin.

## The receiver and the app: `pocs/fjosopptakeren/`

`README.md`, "The page":
> The key stays on the server. **Do not put the page online yet:** until the farm's access code is built, whoever has the address sees the pictures.

`README.md`, "The receiver":
> | `401 {"error": "key missing or wrong"}` | the same on every address |

> The log never holds a password or the app's key.

`README.md`, "The receiver", the `/day` contract **[changed by this PR]** (`gaps` is new):
> `before` says whether any picture came earlier; `gaps` has the times of the last picture before and the first after each stretch of more than 10 minutes without any, newest first, with `"to": null` while it goes on

`receiver/receiver/store.py`, `_text`:
> Always as long, so that texts sort as the times do, and the first 15 characters name the ten minutes.

## Verification guides and budgets: `docs/agents/verify/`

`README.md`, "Evidence":
> Never use the farm's camera, a real key or production: upload generated sample images to a local receiver.

`README.md`, "Budgets":
> | Downloads of one picture (`/bilde/<id>`) | 1 |

> | axe findings, `serious` or `critical`, in any state | 0 |

`README.md`, "Budgets", Natta's row **[changed by this PR]**. On `main` the limit is `1, under 20 kB`; issue #90's `## Decisions` allows the change:
> | Questions to `/_serverFn/` when Natta is opened, and the size of the answer | 1, under 20 kB for a day without gaps; up to 34 kB when every picture has a gap around it |

`features/natta.md`, "Sub-features":
> Times are Norwegian, and the day is counted from the receiver's clock, whatever the phone is set to.

> A picture is whole in a 3:2 box, with bars when it has another shape. The box is there before the picture.

> The end: «Døgnet starter 6. april 06:41», or «Første bilde kom 04:12» when nothing came before the day.

> «Henter natta» until the answer comes. «Venter på det første bildet» when the camera has never sent anything.

`features/natta.md`, "Sub-features", gaps and the line **[changed by this PR]**:
> More than 10 minutes without a picture is a gap, counted from every picture and not only those shown: a dashed row under the first picture after it, «37 min uten bilder» and «23:41–00:18». Its hour says «1 hull». A gap from before the day has its date and its whole length: «5. april 22:10–09:55». One going on now is on top in amber: «06:03–nå».
