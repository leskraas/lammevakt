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

Check it, from the repo root: `scripts/check-pocs.sh nytt-lam`.
