"""Fetches the open pictures and writes their answer file, from marks.txt.
Each picture is checked before it is saved: a source that is asked too fast
answers with text, and a download can stop halfway."""

import argparse
import csv
import io
import re
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from pathlib import Path
from urllib.request import urlopen

from PIL import Image, ImageFilter, UnidentifiedImageError

from .answers import COLUMNS, PARTS

MARKS = Path(__file__).parent / "marks.txt"
PICTURES = Path(__file__).parent.parent / "pictures"
LAMBING_SHEEP_URL = "https://huggingface.co/datasets/CondorG/LambingSheep/resolve/148bd1f6a472900d284705e383b0c5a3592b7a5b"
OPEN_IMAGES_URL = "https://open-images-dataset.s3.amazonaws.com"
TIMEOUT = 30  # seconds without an answer
WAITS = (1, 4, 15, 60)  # seconds before each new try
AT_ONCE = 6
# What a lost connection, a refusal or bytes that are no whole picture can raise.
FAILURES = (OSError, HTTPException, SyntaxError, ValueError, Image.DecompressionBombError)

LAMBING_SHEEP = "LambingSheep"
FOLDERS = {"judge": "test", "tune": "train"}  # LambingSheep's own parts
# The first number of a LambingSheep name: kind, posture, pawing.
BEHAVIOURS = {
    "0": ("calm ewe", "upright", "no"),
    "1": ("calm ewe", "lying", "no"),
    "2": ("ewe pawing", "upright", "yes"),
    "3": ("ewe walking", "upright", "no"),
    "4": ("ewe lying down or getting up", "changing", "no"),
    "5": ("ewe lying down or getting up", "changing", "no"),
}
COPIES = {
    "blurred": lambda image: image.filter(ImageFilter.GaussianBlur(max(image.size) / 80)),
    "dark": lambda image: image.point(lambda value: value * 0.12),
}
LAMB = {"": "no", "+": "yes", "?": ""}


def read_marks(path):
    """The rows of the answer file. Each also has its `url`, or for a copy its `original`."""
    rows, copies, heading = {}, [], None
    for number, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        line = line.split("#")[0].strip()
        if line.startswith("["):
            heading = re.fullmatch(rf"\[({'|'.join(PARTS)}): (.+)\]", line)
            if not heading:
                raise ValueError(f"{path} line {number}: {line!r} is not [part: kind]")
            continue
        for mark in line.split():
            row = _row(mark, *heading.groups()) if heading else None
            wrong = None
            if not row:
                wrong = f"does not fit under {heading[0]}" if heading else "has no [part: kind] above it"
            elif row["picture"] in rows:
                wrong = "is listed twice"
            elif "original" in row and mark[-1] in "+?":
                wrong = f"is a copy: change the sign of its original under [{row['part']}: {LAMBING_SHEEP}]"
            if wrong:
                raise ValueError(f"{path} line {number}: {mark!r} {wrong}")
            if row["lamb"] == "yes":
                row["kind"] = "lamb"  # follows the sign, so a corrected picture never keeps a wrong kind
            rows[row["picture"]] = row
            if "original" in row:
                copies.append(row)
    for row in copies:
        original = rows.get(row["original"])
        if not original or original["part"] != row["part"]:
            raise ValueError(f"{path}: {row['picture']!r} has no original in the part {row['part']!r}")
        row["lamb"] = original["lamb"]
    parts = {}
    for row in rows.values():
        if row["clip"] and parts.setdefault(row["clip"], row["part"]) != row["part"]:
            raise ValueError(f"{path}: clip {row['clip']!r} is in both parts")
    return list(rows.values())


def _row(mark, part, kind):
    row = dict.fromkeys(COLUMNS, "") | {"part": part, "kind": kind}
    ewe = re.fullmatch(r"(([0-5])_\d+)_(\d+)([+?]?)", mark)
    other = re.fullmatch(r"((?:train|validation|test)/([0-9a-f]{16}))([+?]?)", mark)
    if ewe and kind in COPIES:
        # No place in the clip, posture or pawing: a copy is no picture in a row, and may not show them.
        name = mark.rstrip("+?")
        return row | {"picture": f"{name}-{kind}.jpg", "clip": ewe[1], "original": f"{name}.jpg"}
    if ewe and kind == LAMBING_SHEEP:
        picture = f"{ewe[1]}_{ewe[3]}.jpg"
        shows, posture, pawing = BEHAVIOURS[ewe[2]]
        return row | {
            "picture": picture, "url": f"{LAMBING_SHEEP_URL}/{FOLDERS[part]}/{picture}", "clip": ewe[1], "order": ewe[3],
            "kind": shows, "lamb": LAMB[ewe[4]], "posture": posture, "pawing": pawing,
        }
    if other and kind not in (LAMBING_SHEEP, *COPIES):
        return row | {"picture": f"{other[2]}.jpg", "url": f"{OPEN_IMAGES_URL}/{other[1]}.jpg", "lamb": LAMB[other[3]]}
    return None


def download(url):
    """The bytes of a whole JPEG. Tries again until WAITS is used up, then raises what went wrong last."""
    for wait in (*WAITS, None):
        try:
            with urlopen(url, timeout=TIMEOUT) as answer:
                data = answer.read()
            with Image.open(io.BytesIO(data), formats=["JPEG"]) as image:
                image.load()  # reads all of it, so a picture cut short fails here
            return data
        except FAILURES as error:
            if wait is None:
                if isinstance(error, UnidentifiedImageError):
                    raise ValueError("the source answered with something that is no JPEG") from error
                raise
            time.sleep(wait)


def copy_of(path, kind):
    with Image.open(path) as image:
        out = io.BytesIO()
        COPIES[kind](image.convert("RGB")).save(out, "JPEG", quality=90)
    return out.getvalue()


def fetch(rows, folder):
    """Makes every picture that is not in the folder. Returns what went wrong, by picture."""
    wrong = []

    def make(row):
        path = folder / row["picture"]
        # After one failure no new picture is started: with the network down, each would wait in vain.
        if wrong or path.exists():
            return
        try:
            data = download(row["url"]) if "url" in row else copy_of(folder / row["original"], row["kind"])
        except FAILURES as error:
            wrong.append(f"{row['picture']}: {str(error) or type(error).__name__}")
            return
        part = folder / f".{row['picture']}.part"  # renamed when whole, so a stopped run leaves no half picture
        part.write_bytes(data)
        part.replace(path)

    folder.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for made_from in ("url", "original"):  # a copy needs its original first
            list(pool.map(make, [row for row in rows if made_from in row]))
    return wrong


def table(rows):
    """Pictures of each kind, with no lamb, a lamb and unclear, per part."""
    counts = Counter((row["kind"], row["part"], row["lamb"]) for row in rows)
    counts.update(("**All**", row["part"], row["lamb"]) for row in rows)
    lines = ["| Kind | " + " | ".join(f"{part}: no lamb | lamb | unclear" for part in PARTS) + " |", "| --- " * 7 + "|"]
    for kind in dict.fromkeys([*(row["kind"] for row in rows), "**All**"]):
        lines.append(f"| {kind} | " + " | ".join(str(counts[kind, part, lamb]) for part in PARTS for lamb in ("no", "yes", "")) + " |")
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="picture_test.fetch", description="Fetch the open pictures and write their answer file.")
    parser.add_argument("folder", type=Path, nargs="?", default=PICTURES, help="where the pictures and answers.csv go")
    parser.add_argument("--marks", type=Path, default=MARKS, help="the list of pictures and what they show")
    args = parser.parse_args(argv)
    try:
        rows = read_marks(args.marks)
        wrong = fetch(rows, args.folder)
        if wrong:
            stopped = "stopped before writing answers.csv; one from an earlier run is unchanged."
            sys.exit("\n".join([f"{stopped} Run it again to fetch the rest. Could not fetch:", *wrong]))
        answers = args.folder / "answers.csv"
        with open(answers, "w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(file, COLUMNS, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(rows)
    except (OSError, ValueError) as error:
        sys.exit(f"stopped: {error}")
    print(f"{table(rows)}\n\n{len(rows)} pictures: {answers}")


if __name__ == "__main__":
    main()
