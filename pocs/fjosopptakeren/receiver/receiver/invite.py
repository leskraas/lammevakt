"""Makes an invitation to Lammevakt from the receiver's machine: the farm's first link, and the way back in when every phone is lost.
Whoever can run this has the key already, and that opens every picture (ADR 0010)."""

import json
import sys
import tomllib
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from .settings import load


class _Stay(urllib.request.HTTPRedirectHandler):
    """The key goes to the one address in the settings, and nowhere it points."""

    def redirect_request(self, *args):
        return None


def _app(settings_file, given):
    app = given or tomllib.loads(Path(settings_file).read_text(encoding="utf-8")).get("alerts", {}).get("app")
    if not app:
        sys.exit("no invitation: the app's address is not in the settings. Give it last: https://...")
    try:
        parts = urlsplit(app)
        host = parts.hostname
    except (TypeError, ValueError):
        host = None
    if not host or not (parts.scheme == "https" or (parts.scheme == "http" and host in ("127.0.0.1", "localhost"))):
        sys.exit("no invitation: the app's address must start with https://")
    return f"{parts.scheme}://{parts.netloc}"


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit("usage: python -m receiver.invite <settings.toml> [the app's address]")
    try:
        key = load(sys.argv[1]).key
        app = _app(*sys.argv[1:], *[None] * (3 - len(sys.argv)))
        question = urllib.request.Request(f"{app}/invitasjon", method="POST", data=b"", headers={"Authorization": f"Bearer {key}"})
        with urllib.request.build_opener(_Stay).open(question, timeout=20) as answer:
            link = json.load(answer)["link"]
    except urllib.error.HTTPError as error:
        with error:
            why = "the app has another key than this receiver" if error.code == 401 else f"the app answered {error.code}"
        sys.exit(f"no invitation: {why}")
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"no invitation: {getattr(error, 'reason', None) or error}")
    print(f"This link lets one person into Lammevakt, once, within 24 hours:\n\n{link}\n\nSend it only to the one it is for.")


if __name__ == "__main__":
    main()
