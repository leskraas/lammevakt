"""The owner's way in when no phone is: asks the app for an invitation, and prints its link (ADR 0011).
On the machine: sudo lammevakt-inviter [the app's address]"""

import json
import sys
import tomllib
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from .settings import load

TIMEOUT = 15  # seconds: the app may have to wake its database


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # the key goes to one address only


def ask_app(app, key, path, body=None):
    """What the app answers at one of the addresses its door names for us. Only over HTTPS, but for a test on this machine."""
    address = urlsplit(app)
    if not address.hostname or (address.scheme != "https" and (address.scheme, address.hostname) != ("http", "127.0.0.1")):
        raise ValueError("the app's address must start with https://")
    request = urllib.request.Request(
        f"{address.scheme}://{address.netloc}{path}", json.dumps(body or {}).encode(), method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.build_opener(_NoRedirect).open(request, timeout=TIMEOUT) as answer:
        return json.load(answer)


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit("usage: python -m receiver.invite <settings.toml> [the app's address]")
    try:
        settings = load(sys.argv[1])
        alerts = tomllib.loads(Path(sys.argv[1]).read_text(encoding="utf-8")).get("alerts")
        app = sys.argv[2] if len(sys.argv) == 3 else alerts.get("app") if isinstance(alerts, dict) else None
        if not isinstance(app, str) or not app:
            raise ValueError("write the app's address after the command, such as https://app.example.no")
        link = ask_app(app, settings.key, "/invitasjon")["link"]
    except urllib.error.HTTPError as error:
        why = " It does not know this machine's key: is RECEIVER_KEY in the app the key in the settings?" if error.code == 401 else ""
        sys.exit(f"no invitation: the app answered {error.code}.{why}")
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"no invitation: {error}")
    print("Open this link on the phone that is to get in. It works once, for 24 hours. Send it to nobody else.")
    print(link)


if __name__ == "__main__":
    main()
