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
- **The words** of the question are in `picture_test/question.py`, and those of `count` in the receiver. The report
  names their version, and `answers.json` holds them in full.
- **Prices** are in `picture_test/claude.py`, with the date they were read. A
  model that is not there is refused.
- Each answer is saved in `answers.json` as it comes. A run that was cut off
  can't go on: starting it again asks, and pays, from the beginning.

### Does it just say yes, and do more pictures help?

Two settings, for any model:

- **`--wording turned`** asks "is the picture without a lamb?" instead of "is
  there a lamb?". Only that question turns. The model answers what it was asked,
  and the command turns the answer back, so the report reads as usual.
- **`--in-a-row`** asks about clips instead of pictures: twice for each clip with at least 2
  pictures that have an `order`, first with the clip's first picture alone, then
  with its first 2 or 3 in order and numbered. The report sets pawing
  with one picture beside pawing with several; the rest of it is about the
  questions with several. A lamb or pawing in one of the pictures shown is in
  the clip, also when the first picture alone does not show it; where the pictures differ in posture, posture is not counted.
  There are few such clips, so read the counts: a run can pass by luck. And a good
  result does not carry over to the barn, where the pictures are further apart.

A third wording is the one that counts for Lammevakt:

- **`--wording count`** asks how many lambs there are, with the words, the form and the room for an answer that the receiver in the barn uses:
  they stand in [its `question.py`](../fjosopptakeren/receiver/receiver/question.py), and so does the price of its model. 1 or more is a yes. Each number is in
  `answers.json`, but the answer file only says whether there is a lamb, so nothing says whether the number is right. Pawing isn't asked about, and it can't be used with `--in-a-row`.

Put two or more saved runs side by side. It asks nothing, costs nothing and needs no key:

```bash
uv run --frozen python -m picture_test.compare runs/<run> runs/<another run> ...
```

It prints one table with a row per run and the numbers from each run's own report: lambs
found, false alarms per night, posture, pawing, cost per season and the outcome. Below it, each run's
folder and settings. A run with another answer file or part is refused, and so is one with other
pictures under the same names, among the runs with `--in-a-row` or among those without. A run that was cut off is marked "not complete" and is not judged.

For two of the runs that differ only in wording (questions a night may differ) it also counts how often the lamb answer
flipped: in all, with a lamb and without, with the names of the pictures. A change to or from
"cannot tell" is counted apart, and so are pictures only one of the runs was asked about. The name of a
run's folder says `turned` and `in-a-row`.

**The order of the real run**, a dry run before each:

1. On `--part tune`: run each model with all three wordings and with `--in-a-row`,
   put them side by side, and change the words in `picture_test/question.py`. Repeat until it stops getting better.
2. Choose the model, wording and pictures per question, and leave the words alone from here.
3. Run that once on `--part judge`. That is the verdict. With `--in-a-row` it needs as
   much as with one picture, 300 clips without a lamb and 30 with one; with fewer,
   judge with one picture and use the clips for pawing only. Tuning after having seen it makes the
   next verdict worth less.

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

### The open pictures

One command fetches a test set of open pictures into `pictures/`, with its
answer file:

```bash
uv run --frozen python -m picture_test.fetch     # 491 pictures, about 220 MB
uv run --frozen python -m picture_test pictures pictures/answers.csv always-yes --part judge
```

Run it again and it fetches only what is missing. A download that fails is
tried again, five tries in all; then the command names the picture and stops.

| Kind | tune: no lamb | lamb | unclear | judge: no lamb | lamb | unclear |
| --- | --- | --- | --- | --- | --- | --- |
| calm ewe | 9 | 0 | 2 | 17 | 0 | 6 |
| lamb | 0 | 15 | 0 | 0 | 53 | 0 |
| ewe pawing | 11 | 0 | 1 | 43 | 0 | 0 |
| ewe walking | 0 | 0 | 4 | 2 | 0 | 13 |
| ewe lying down or getting up | 2 | 0 | 14 | 54 | 0 | 1 |
| blurred | 6 | 0 | 0 | 27 | 0 | 0 |
| dark | 6 | 0 | 0 | 27 | 0 | 0 |
| person | 7 | 0 | 0 | 26 | 0 | 0 |
| dog | 6 | 0 | 0 | 24 | 0 | 0 |
| cat | 5 | 0 | 0 | 19 | 0 | 0 |
| sack | 2 | 0 | 0 | 9 | 0 | 0 |
| hay or straw | 7 | 0 | 0 | 27 | 0 | 0 |
| sheep far away | 4 | 0 | 0 | 8 | 0 | 2 |
| no sheep | 5 | 0 | 0 | 21 | 0 | 0 |
| other sheep | 0 | 0 | 0 | 5 | 0 | 1 |
| **All** | 70 | 15 | 21 | 309 | 53 | 23 |

- **Not tested**, because no open picture of it was found: an empty pen. Also
  missing: night pictures, straw bedding under the sheep, a birth. The sacks
  are few and none lies in a pen. People, dogs and cats are not in a barn with sheep.
- **Sources**: [LambingSheep](https://huggingface.co/datasets/CondorG/LambingSheep)
  (Apache-2.0), one shed in daylight; its `test` part is `judge`, and some whole
  clips of `train` are `tune`. The rest is [Open Images V7](https://storage.googleapis.com/openimages/web/index.html)
  (CC BY 2.0), picked by eye. The blurred and dark pictures are copies of
  LambingSheep pictures without a lamb.
- **Pictures in a row are much alike**: the 47 LambingSheep pictures with a lamb
  in `judge` come from 32 clips, so they count for less than 47 separate ones. Of the 309
  without a lamb, 116 come from 54 clips and 54 are blurred or dark copies of those, so the
  report's line on how many false alarms there could still be is too hopeful.
- **How the lambs were marked**: a Claude model looked at every picture twice, the second
  time mirrored, in another order and under a number instead of its name. Both looks were made in
  the same session, so the second is not fully independent. Pictures with sheep were looked
  at in full size (the largest scaled to about 2,000 pixels), most others in smaller copies.
  Where the looks disagreed, or neither could say, the picture is unclear and not counted.
  A review in a fresh session looked once more, mostly at smaller copies, and made one more unclear.
- **Look at the wrong pictures a report names**: a Claude model marked what Claude models are tested on,
  and one wrong mark can decide: a single false alarm in `judge` is about 1.6 a night, and fails.
- **To correct one**, change its sign in `picture_test/marks.txt` (nothing: no
  lamb, `+`: a lamb, `?`: unclear) and run the fetch command again. It prints the
  table above anew. For a blurred or dark copy, change the sign of its original.

Check it, from the repo root: `scripts/check-pocs.sh nytt-lam`.
