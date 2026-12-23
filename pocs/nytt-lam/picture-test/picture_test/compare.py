"""Puts saved runs side by side in one table, and counts how often the lamb answer
flipped between two that differ only in wording. Asks nothing: it reads what the runs saved."""

import argparse
import json
import sys
from itertools import combinations
from pathlib import Path

from .answers import CANNOT_TELL, NO_ANSWER
from .report import count, not_complete, noun, scored, summary, table

# With another part or answer file the numbers would be about other pictures.
MUST_MATCH = {"part": "part", "answers_version": "answer file"}
# If any of these differs, a flip would say nothing about the wording. The last two are only in runs that asked Claude.
SAME_FOR_FLIPS = ("model", "in_a_row", "effort", "question_version")


def read_run(folder):
    try:
        run = json.loads((folder / "answers.json").read_text(encoding="utf-8"))
    except ValueError as error:
        raise ValueError(f"the answers in {folder} can't be read: {error}") from None
    if missing := {*MUST_MATCH, "pictures_version", "wording", "in_a_row"} - run.keys():
        raise ValueError(f"{folder} was saved before runs could be compared, it has no {', '.join(sorted(missing))}")
    return run


def refuse_unlike(folders, runs):
    def refuse_another(key, name, folder, run, other_folder, other):
        if run[key] != other[key]:
            raise ValueError(f"{folder} can't be compared with {other_folder}, it has another {name}: {run[key]} and {other[key]}")

    firsts = {}  # with one picture and in a row: other questions, which need not show the same pictures
    for folder, run in zip(folders, runs):
        for key, name in MUST_MATCH.items():
            refuse_another(key, name, folder, run, folders[0], runs[0])
        firsts.setdefault(run["in_a_row"], (folder, run))
        refuse_another("pictures_version", "set of pictures", folder, run, *firsts[run["in_a_row"]])


def flips(first, second):
    """Only what both runs were asked about, and how much that leaves out."""
    only_one = {row["picture"] for row in scored(first)} ^ {row["picture"] for row in scored(second)}
    answers = {row["picture"]: row["given"]["lamb"] for row in scored(second)}
    pairs = [(row, row["given"]["lamb"], answers[row["picture"]]) for row in scored(first) if row["picture"] in answers]
    usable = [pair for pair in pairs if NO_ANSWER not in pair[1:]]
    changed = [pair for pair in usable if pair[1] != pair[2]]
    unsure = [pair for pair in changed if CANNOT_TELL in pair[1:]]
    flipped = [pair for pair in changed if pair not in unsure]
    groups = {"In all": ("yes", "no", ""), "With a lamb": ("yes",), "Without a lamb": ("no",)}
    of = lambda found, lambs: sum(row["lamb"] in lambs for row, *_ in found)
    lines = table(
        (f"{noun(first).capitalize()}s", "Lamb answer flipped", f'Changed to or from "{CANNOT_TELL}"'),
        [(name, *(count(of(found, lambs), of(usable, lambs)) for found in (flipped, unsure))) for name, lambs in groups.items()],
    )
    lines += ["", f"Not counted, no usable answer in one of the runs: {len(pairs) - len(usable)}.", "", f"Asked about in only one of the runs: {len(only_one)}."]
    for title, found in (("Flipped", flipped), (f'Changed to or from "{CANNOT_TELL}"', unsure)):
        if found:
            named = [(row["picture"], row["lamb"] or "nobody can say", one, other) for row, one, other in found]
            lines += ["", f"{title}:", "", *table((noun(first).capitalize(), "Lamb", first["wording"], second["wording"]), named)]
    return lines


def main(argv=None):
    parser = argparse.ArgumentParser(prog="picture_test.compare", description="Put saved runs side by side in one table. Asks nothing and costs nothing.")
    parser.add_argument("runs", type=Path, nargs="+", metavar="run", help="the folder of a run, under runs/; two or more")
    folders = parser.parse_args(argv).runs
    if len(folders) < 2:
        parser.error("give two or more runs")
    try:
        runs = [read_run(folder) for folder in folders]
        refuse_unlike(folders, runs)
    except (OSError, ValueError) as error:
        sys.exit(f"nothing compared: {error}")
    rows = [{"Run": str(number), **summary(run)} for number, run in enumerate(runs, 1)]
    lines = [f"# Runs on the part `{runs[0]['part']}`, side by side", "", *table(tuple(rows[0]), [tuple(row.values()) for row in rows]), ""]
    for number, (folder, run) in enumerate(zip(folders, runs), 1):
        settings = [f"{run['questions_a_night']:g} questions a night", f"{run['questions_a_season']:g} a season"]
        if "effort" in run:
            settings += [f"effort `{run['effort']}`", f"question version `{run['question_version']}`"]
        lines += [f"- Run {number}: {', '.join([str(folder), *settings, *filter(None, [not_complete(run)])])}"]
    flipped = []
    for (one, first), (other, second) in combinations(enumerate(runs, 1), 2):
        if first["wording"] != second["wording"] and all(first.get(key) == second.get(key) for key in SAME_FOR_FLIPS):
            flipped += ["", f"## Run {one} and {other}: how often the lamb answer flipped with the wording", "", *flips(first, second)]
    print("\n".join([*lines, *(flipped or ["", "No flips counted: no two of these runs differ only in wording."])]))


if __name__ == "__main__":
    main()
