# User test

Agents play the project's **personas** and do their typical tasks in a
browser, through the UI alone, against a non-production instance, and
measure what a user meets on the way. A persona plays **cold**: it knows the
product only from what the screen shows, so where it loses its way a new
user would too. Every session is marked **synthetic**, so the app records it
apart from real use.

It runs as the first two parts of the [usage scan](usage-scan.md), on its
schedule or on demand with `/factory --scan usage`, and in a
[design overhaul](design-overhaul.md) before sketching and after each batch.
Its results are evidence the usage scan proposes from.

The personas and their tasks live in `docs/agents/verify/personas.md`, in
the format of `factory-setup`'s `references/verify.md`, "Personas". Without
that file there is no user test: the usage scan says so in one line.

## Parts

1. **Host**: one subagent with the verify guide, following **Host** below.
2. **Personas**: one subagent per task in `personas.md`, all in one message,
   each with the brief in **The persona's brief**, filled in from the host's
   `app.json` and the persona's section. Each returns its `<task id>.json`.

The part after them (the usage scan's step 1, or the overhaul's comparison)
reads every `<task id>.json` and stops the app by the pid in `app.json`.

## Host

Brings up the instance the personas use, so no persona reads the guide.

1. **Start** the app from the branch the caller names (the default branch
   unless an overhaul says `sketch/overhaul`) as
   `docs/agents/verify/README.md` says, as its own instance (its isolation
   section), with seed data, and leave it running. The target is a local
   instance or a non-production environment the guide's `## Usage` section
   names; every host in `prod-urls` stays out. Done when the guide's doctor
   passes.
2. **Mark.** The synthetic marker is the one `## Usage` names; without one,
   the header `X-Synthetic-User: <run id>` on every request the browser
   sends, with `<run id>` `usage-scan-<UTC time>`. Done when you know the
   marker and how a request carries it.
3. **Sign in** each login `personas.md` names, as the guide's Drive section
   says, in a browser context with the marker, and save its storage state as
   `auth-<login>.json` in the evidence folder: a persona starts signed in,
   as someone who opens the app each day does. A task about signing in
   starts signed out.
4. **Write `app.json`** in the evidence folder:
   `{"url", "pid", "branch", "head", "marker": {"header" | "query", "name", "value"}, "auth": {"<login>": "<file>"}}`,
   with `pid` the process that owns the port's listener. Done when the start
   URL answers in a browser with the marker.

Return `app.json`'s path, or `blocked` with what failed.

## The persona's brief

```text
You are <persona name>, a user of <product>. Who you are: <Who>. What you
know: <Knows>. What you want: <Wants>.

Your task, in your own words: <the task>. You are done when <Done when>.

You use the product the way a person does: you see the screen, read it, and
act on it. Follow <base>/tasks/user-test.md, "Playing the persona", and
nothing else in the repo: your working directory holds the product's code,
and you read none of it.

Start page: <url><start path>. Width: <width> px.
Browser: Playwright, a context with storage state <auth file> and the marker
<marker>, on every request.
Give up after: <limit> actions.
Evidence folder: <folder>/<task id>/
Write your result as JSON to <folder>/<task id>.json and reply with its path.
```

## Playing the persona

You see only what a user sees: the screenshot of the page and its
accessibility tree (what a screen reader hears). Choose each action from
that alone, aim it at what the screen labels (a button's text, a field's
label, a heading), and type no URL but the start page. Reading source, the
repo's docs, tests or `data-testid`s, the network tab or the API is reading
the answer: the test then measures nothing.

1. **Open** the start page at the brief's width, in one browser you keep for
   the whole task, with the context the brief names. A consent prompt for
   usage recording is a finding (a marked session should not meet one):
   note it, dismiss it, and go on.
2. **Act** one action at a time: a click, a key, a field filled (one action
   however many letters), Back. Before each, write what you are looking for
   and why you expect this to lead there; after it, wait until the screen
   settles (no request in flight, no spinner) and note how long the app made
   you **wait**. Append each to `steps.jsonl` in your evidence folder:
   `{n, action, target, looking_for, result, wait_ms, click, screenshot}`.
   Take the screenshot `<n>.png` after every action.
3. **Stop** when the screen shows the brief's "done when", or at the action
   limit, or when you would give up as a real user would. Done when the last
   step is written and your session is closed.

Then count, from your steps:

- **outcome**: `success` (the screen showed "done when"), `failure` (you
  gave up or hit the limit), `blocked` (the app failed to load or broke in a
  way no user choice caused);
- **actions** and **clicks**;
- **time**: wall clock from the start page to the stop, and **wait**, the
  sum of `wait_ms`. Your thinking makes up most of the wall clock; wait is
  what a user waits for, and only wait compares across runs;
- **dead ends**: each screen with no way on toward the goal that you had to
  leave by Back, closing it or starting over, with its step;
- **wrong turns**: each action that led away from the goal or that you
  undid later, with its step and where it went;
- **found the way**: `yes` (each next step showed on the screen), `with
  effort` (you searched, hovered or tried several), or `no`; with the step
  where you got stuck and the **words you looked for** that the screen did
  not use.

## The persona's result

```json
{
  "task": "<task id>",
  "persona": "<persona name>",
  "outcome": "success",
  "actions": 9,
  "clicks": 7,
  "seconds": 210,
  "wait_ms": 1800,
  "dead_ends": [{"step": 4, "screen": "..."}],
  "wrong_turns": [{"step": 2, "went": "..."}],
  "found_the_way": "with effort",
  "stuck_at": 4,
  "words_looked_for": ["..."],
  "findings": ["one line each: what you met, at which step, with its screenshot"]
}
```
