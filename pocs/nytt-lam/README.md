# Nytt lam

- **Idea**: an alert with a picture when a newborn lamb appears in the pen.
- **Job**: 1 (know a ewe is lambing).
- **Borrows from**: Corlan.
- **Verdict**: open, 2026-12-23. Only the picture test below is built; the app
  waits (ADR 0001).

## The picture test

An offline test in `picture-test/`: does a model see lambs, or does it just say
yes? It asks a model about each picture in a folder and scores its answers
against an answer file. So far there are three stand-in models and no real one.
It needs [uv](https://docs.astral.sh/uv/).

```bash
cd pocs/nytt-lam/picture-test
uv run --frozen python -m picture_test <folder> <answers.csv> always-yes --part judge
```

It prints passed, failed or not judged, and where `report.md` is. Each run gets its own folder
under `runs/`, with the report and, in `answers.json`, every answer the model
gave beside the right one. Git ignores `runs/` and `pictures/` here: never
commit a picture.

- **Models**: `always-yes`, `always-no` and `always-right`. The first two must
  never pass. A new model goes in `picture_test/models.py`.
- **`--part`**: tune the instructions on `tune`, judge them on `judge`. Only
  `judge` can say passed or failed, and only with pictures both with and without a lamb.
- **Passed**: at least 90 % of the pictures with a lamb found, and at most one
  false alarm a night. "Cannot tell" on a picture with a lamb is not found; on
  one without, it is no false alarm.
- **Per night**: `--questions-a-minute` (1) and `--hours-a-night` (8). With few
  pictures a model can pass by luck: read the line on how many false alarms a
  night there could still be.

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
