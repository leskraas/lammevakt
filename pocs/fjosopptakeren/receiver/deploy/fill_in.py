"""Writes the machine's address, and the app's when it is given, into the receiver's settings. A file from before the alerts
gets the section. The new file takes the old one's place in one step, and only when the receiver can read it.
Prints the app's address, or nothing when there is none.

usage: fill_in.py <settings.toml> <address> [<https://the app>]"""

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from receiver.rewrite import put, rewrite  # noqa: E402


def with_app(text, app):
    """A file from before the alerts gets the section."""
    is_new = not re.search(r"(?m)^\s*\[\s*alerts\s*\]", text)
    changed = put(text, "alerts", "app", f'"{app}"', "After this many minutes without a picture the app alerts the phones, and once more when they are back.")
    return changed + "minutes = 10\n" if is_new else changed


def main(file, address, app=""):
    text = re.sub(r'(?m)^passive_address = "[^"]*"', f'passive_address = "{address}"', file.read_text(encoding="utf-8"))
    if app:
        text = with_app(text, app)

    def check(settings):
        if settings.passive_address != address:
            raise ValueError(f'write passive_address = "{address}" under [ftp]')
        if app and settings.app != app:
            raise ValueError(f'write app = "{app}" under [alerts]')

    print(rewrite(file, text, check).app or "")


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]), *sys.argv[2:])
    except (OSError, ValueError) as error:
        sys.exit(str(error))
