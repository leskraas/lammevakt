"""Changes the receiver's settings file. The new file takes the old one's place in one step, and only when the receiver can read it."""

import os
import re
import shutil

from .settings import load

OWNERS = ("root", "fjosopptakeren")  # the receiver may read it, and nobody else


def put(text, section, name, value, comment=None):
    """The text with this line under its section, in place of the one there, also one that is commented out. A file without the
    section gets it at the end, with a comment above it."""
    line, lines = f"{name} = {value}", text.splitlines()
    start = next((i for i, one in enumerate(lines) if re.fullmatch(rf"\s*\[\s*{section}\s*\]\s*(#.*)?", one)), None)
    if start is None:
        return "\n".join([*lines, "", *([f"# {comment}"] if comment else []), f"[{section}]", line, ""])
    end = next((i for i in range(start + 1, len(lines)) if lines[i].lstrip().startswith("[")), len(lines))
    at = next((i for sign in ("", "#") for i in range(start + 1, end) if re.match(rf"\s*{sign}\s*{name}\s*=", lines[i])), None)
    if at is None:
        lines.insert(start + 1, line)
    else:
        lines[at] = line
    return "\n".join([*lines, ""])


def rewrite(file, text, check=lambda settings: None, owners=OWNERS):
    """Gives the settings as they are now. Raises ValueError or OSError, and then nothing is changed. `check` raises for what is not as it should be."""
    beside = file.with_name(f"{file.name}.new")
    try:
        with open(os.open(beside, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as new:
            new.write(text)
            new.flush()
            os.fsync(new.fileno())
        settings = load(beside)
        check(settings)
        shutil.chown(beside, *owners)
        os.chmod(beside, 0o640)
        os.replace(beside, file)
    finally:
        beside.unlink(missing_ok=True)
    return settings
