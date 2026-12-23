"""The answer file: what each picture shows, one row per picture."""

import csv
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
