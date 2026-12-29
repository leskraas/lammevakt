"""Writes the machine's address, and the app's when it is given, into the receiver's settings. A file from before the alerts
gets the section. The new file takes the old one's place in one step, and only when the receiver can read it.
Prints the app's address, or nothing when there is none.

usage: fill_in.py <settings.toml> <address> [<https://the app>]"""

import os
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from receiver.settings import load  # noqa: E402


def with_app(text, app):
    line = f'app = "{app}"'
    lines = text.splitlines()
    start = next((i for i, one in enumerate(lines) if re.fullmatch(r"\s*\[\s*alerts\s*\]\s*(#.*)?", one)), None)
    if start is None:
        return "\n".join([*lines, "", "# After this many minutes without a picture the app alerts the phones, and once more when they are back.", "[alerts]", line, "minutes = 10", ""])
    end = next((i for i in range(start + 1, len(lines)) if lines[i].lstrip().startswith("[")), len(lines))
    at = next((i for sign in ("", "#") for i in range(start + 1, end) if re.match(rf"\s*{sign}\s*app\s*=", lines[i])), None)
    if at is None:
        lines.insert(start + 1, line)
    else:
        lines[at] = line
    return "\n".join([*lines, ""])


def main(file, address, app=""):
    text = re.sub(r'(?m)^passive_address = "[^"]*"', f'passive_address = "{address}"', file.read_text(encoding="utf-8"))
    if app:
        text = with_app(text, app)
    beside = file.with_name(f"{file.name}.new")
    try:
        with open(os.open(beside, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as new:
            new.write(text)
            new.flush()
            os.fsync(new.fileno())
        settings = load(beside)
        if settings.passive_address != address:
            raise ValueError(f'write passive_address = "{address}" under [ftp]')
        if app and settings.app != app:
            raise ValueError(f'write app = "{app}" under [alerts]')
        shutil.chown(beside, "root", "fjosopptakeren")
        os.chmod(beside, 0o640)
        os.replace(beside, file)
    finally:
        beside.unlink(missing_ok=True)
    print(settings.app or "")


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]), *sys.argv[2:])
    except (OSError, ValueError) as error:
        sys.exit(str(error))
