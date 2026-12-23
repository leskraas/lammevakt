# Nytt lam

- **Idea**: an alert with a picture when a newborn lamb appears in the pen.
- **Job**: 1 (know a ewe is lambing).
- **Borrows from**: Corlan.
- **Verdict**: open, 2026-12-23. Only the picture test below is built; the app
  waits (ADR 0001).

## The picture test

A test in `picture-test/`, offline unless `--real` is given: does a model see lambs, or does it just say
yes? It asks a model about each picture in a folder and scores its answers
against an answer file. The model is Claude, or one of three stand-ins.
It needs [uv](https://docs.astral.sh/uv/).

```bash
cd pocs/nytt-lam/picture-test
uv run --frozen python -m picture_test <folder> <answers.csv> always-yes --part judge
```

It prints passed, failed or not judged, and where `report.md` is. Each run gets its own folder
under `runs/`, with the report and, in `answers.json`, every answer the model
gave beside the right one. Git ignores `runs/` and `pictures/` here: never
commit a picture.

- **Stand-ins**: `always-yes`, `always-no` and `always-right`. The first two must
  never pass. A new one goes in `picture_test/models.py`.
- **Claude**: `claude-haiku-5-5` and `claude-sonnet-5-6`, see below.
- **`--part`**: tune the instructions on `tune`, judge them on `judge`. Only
  `judge` can say passed or failed, and only with pictures both with and without a lamb.
- **Passed**: at least 90 % of the pictures with a lamb found, and at most one
  false alarm a night. "Cannot tell" on a picture with a lamb is not found; on
  one without, it is no false alarm.
- **Per night**: `--questions-a-minute` (1) and `--hours-a-night` (8). With few
  pictures a model can pass by luck: read the line on how many false alarms a
  night there could still be.

### Asking Claude

With a Claude model the command makes a **dry run**: it says how many questions
it would ask, the tokens and the price, and asks nothing. It needs no key.

```bash
uv run --frozen python -m picture_test <folder> <answers.csv> claude-haiku-5-5 --part tune
```

**A real run costs money, and only the owner starts one.** Never send pictures
from the first farm to Claude before the owner and the farmer have said yes.

1. In the [Claude Console](https://platform.claude.com/), make a workspace with
   a spending limit of $20, and create an API key in it.
2. Set it in the shell that starts the run, without leaving it in the shell's
   history, and never in a file: `read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY`
3. Run the dry run's command again with `--real`. Close the shell afterwards.

- **`--limit`** (10 dollars): the run does not start when the estimate is over
  it, and stops before the next question once it is reached. The report then
  says "not complete" and gives no verdict. The last question can go a little over.
  A try with no reply may be paid for too, so it counts as the longest answer there is room for.
- **`--effort`** (`low`): how much Claude thinks before it answers. Thinking is
  paid as tokens out.
- **`--weeks-a-season`** (6): for the cost per season, day and night.
- **No usable answer** (no reply in time, refused, cut off, wrong form, an
  error) has its own lines. On a picture with a lamb it counts as not found; on
  one without, the picture is left out of the false alarms.
- **Claude is down**: after three failures in a row (no reply, no connection, an
  error), or when a spending limit is used up, the run stops as "not complete".
- **The words** of the question are in `picture_test/question.py`. The report
  names their version, and `answers.json` holds them in full.
- **Prices** are in `picture_test/claude.py`, with the date they were read. A
  model that is not there is refused.
- Each answer is saved in `answers.json` as it comes. A run that was cut off
  can't go on: starting it again asks, and pays, from the beginning.

### The answer file

The answer file is a CSV, separated by commas, with one row per picture:

| Column | Values |
| --- | --- |
| `picture` | file name in the folder |
| `kind` | what the picture shows, in a few words: `calm ewe`, `person`, `blurred` |
| `clip`, `order` | which clip it comes from, and its place in it (a whole number), or empty |
| `part` | `tune` or `judge` |
| `lamb` | `yes`, `no`, or empty when nobody can say; empty is not counted |
| `posture` | `upright`, `lying`, `changing` (on its way down or up), or empty |
| `pawing` | `yes`, `no`, or empty |

A wrong value, or a picture that is not in the folder, stops the command before
the first question, in either part.

Check it, from the repo root: `scripts/check-pocs.sh nytt-lam`.
