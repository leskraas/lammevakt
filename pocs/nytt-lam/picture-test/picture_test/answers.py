"""The answer file: what each picture shows, one row per picture."""

import csv
import hashlib
import json
from pathlib import Path

CANNOT_TELL = "cannot tell"
# Stands where a real model gave no usable answer. Never something a model says.
NO_ANSWER = "no answer"
# What a model is asked about a picture, and the right answers there are.
# A right answer may also be empty: nobody can say, so it is not counted.
QUESTIONS = {
    "posture": ("upright", "lying", "changing"),
    "pawing": ("yes", "no"),
    "lamb": ("yes", "no"),
}
PARTS = ("tune", "judge")
MOST_IN_A_ROW = 3
COLUMNS = ("picture", "kind", "clip", "order", "part", *QUESTIONS)


def read_answers(path, folder):
    """Every row, both parts. Raises ValueError naming the first thing wrong."""
    with open(path, newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file, strict=True)
        try:
            return _rows(reader, path, folder)
        except UnicodeDecodeError:
            raise ValueError(f"{path} is not UTF-8, save it as a UTF-8 CSV") from None
        except csv.Error as error:
            raise ValueError(f"{path} after line {reader.line_num}: {error}") from None


def version_of(rows):
    """The same for the same rows in any order, so two runs with it were scored against the same answers."""
    return hashlib.sha256(json.dumps(sorted([row[column] for column in COLUMNS] for row in rows)).encode()).hexdigest()[:8]


def version_of_pictures(rows, folder):
    """The same when the questions show the same pictures, by name and content."""
    names = sorted({name for row in rows for name in row["pictures"]})
    return hashlib.sha256(json.dumps([[name, hashlib.sha256((folder / name).read_bytes()).hexdigest()] for name in names]).encode()).hexdigest()[:8]


def one_at_a_time(rows):
    """One question per picture. `pictures` names what a question shows, and `picture` is what the report calls it."""
    return [{**row, "pictures": [row["picture"]]} for row in rows]


def in_a_row(rows):
    """Two questions per clip with at least 2 pictures: its first picture alone, for comparison, and its first ones in order.
    Both are scored against what the clip shows."""
    clips = {}
    for row in rows:
        if row["clip"] and row["order"]:
            clips.setdefault(row["clip"], []).append(row)
    questions = []
    for clip, shown in clips.items():
        shown.sort(key=lambda row: int(row["order"]))
        if len({int(row["order"]) for row in shown}) < len(shown):
            raise ValueError(f"clip {clip!r} has two pictures with the same order")
        if len(shown) < 2:
            continue
        shown = shown[:MOST_IN_A_ROW]
        names = [row["picture"] for row in shown]
        right = {**shown[0], **{question: _of_clip(question, [row[question] for row in shown]) for question in QUESTIONS}}
        questions += [{**right, "pictures": names[:1], "first_alone": True}, {**right, "picture": ", ".join(names), "pictures": names}]
    if not questions:
        raise ValueError("no clip in this part has 2 pictures with an order")
    return questions


def _of_clip(question, answers):
    """A lamb or pawing in one picture is in the clip. Otherwise the pictures must agree, or nobody can say."""
    if question != "posture" and "yes" in answers:
        return "yes"
    return answers[0] if len(set(answers)) == 1 else ""


def _rows(reader, path, folder):
    rows, seen = [], set()
    for column in COLUMNS:
        if column not in (reader.fieldnames or ()):
            raise ValueError(f"{path} has no column {column!r}")
    for cells in reader:
        row = {column: cells[column] or "" for column in COLUMNS}
        # One line, so that the report's tables hold and each kind is counted once.
        row["kind"] = " ".join(row["kind"].split())
        if None in cells:
            wrong = "more values than columns"
        elif None in cells.values():
            wrong = "fewer values than columns"
        else:
            wrong = _wrong(row, folder, seen)
        if wrong:
            raise ValueError(f"{path} line {reader.line_num}, picture {row['picture']!r}: {wrong}")
        seen.add(row["picture"])
        rows.append(row)
    return rows


def _wrong(row, folder, seen):
    name = row["picture"]
    if not name or Path(name).name != name:
        return "not a file name"
    if name in seen:
        return "has two rows"
    if not (Path(folder) / name).is_file():
        return f"not in the folder {folder}"
    if not row["kind"]:
        return "kind is empty"
    if row["order"] and not row["order"].isdecimal():
        return f"order can't be {row['order']!r}, only a whole number or empty"
    if row["part"] not in PARTS:
        return f"part can't be {row['part']!r}, only {' or '.join(PARTS)}"
    for question, values in QUESTIONS.items():
        if row[question] and row[question] not in values:
            return f"{question} can't be {row[question]!r}, only {', '.join(values)} or empty"
    return None
