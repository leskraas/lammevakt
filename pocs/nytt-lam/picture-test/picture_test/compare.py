"""Counts how often the lamb answer flipped between two saved runs that differ
only in wording. Asks nothing: it reads what the runs saved."""

import argparse
import json
import sys
from pathlib import Path

from .answers import CANNOT_TELL, NO_ANSWER
from .report import count, noun, scored, table

# If anything else differs, a flip would say nothing about the wording. The last two are only in runs that asked Claude.
MUST_MATCH = {
    "part": "part", "answers_version": "answer file", "model": "model", "in_a_row": "--in-a-row setting",
    "effort": "effort", "question_version": "version of the words",
}


def read_run(folder):
    run = json.loads((folder / "answers.json").read_text(encoding="utf-8"))
    if missing := {"answers_version", "wording", "in_a_row"} - run.keys():
        raise ValueError(f"{folder} was saved before runs could be compared, it has no {', '.join(sorted(missing))}")
    return run


def refuse_unlike(first, second):
    for key, name in MUST_MATCH.items():
        if first.get(key) != second.get(key):
            raise ValueError(f"the runs have another {name}: {first.get(key)} and {second.get(key)}")
    if first["wording"] == second["wording"]:
        raise ValueError(f"both runs have the wording {first['wording']}")


def flips(first, second):
    """Only what both runs were asked about."""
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
    lines += ["", f"Not counted, no usable answer in one of the runs: {len(pairs) - len(usable)}."]
    for title, found in (("Flipped", flipped), (f'Changed to or from "{CANNOT_TELL}"', unsure)):
        if found:
            named = [(row["picture"], row["lamb"] or "nobody can say", one, other) for row, one, other in found]
            lines += ["", f"{title}:", "", *table((noun(first).capitalize(), "Lamb", first["wording"], second["wording"]), named)]
    return lines


def main(argv=None):
    parser = argparse.ArgumentParser(prog="picture_test.compare", description="Count the flips between two saved runs that differ only in wording. Asks nothing.")
    parser.add_argument("runs", type=Path, nargs=2, metavar="run", help="the folder of a run, under runs/")
    folders = parser.parse_args(argv).runs
    try:
        runs = [read_run(folder) for folder in folders]
        refuse_unlike(*runs)
    except (OSError, ValueError) as error:
        sys.exit(f"nothing compared: {error}")
    lines = [f"# {runs[0]['model']} on the part `{runs[0]['part']}`, with the lamb question turned round", ""]
    for folder, run in zip(folders, runs):
        lines += [f"- {run['wording']}: {folder}" + (f", {run['stopped']}" if run["stopped"] else "")]
    print("\n".join([*lines, "", *flips(*runs)]))


if __name__ == "__main__":
    main()
