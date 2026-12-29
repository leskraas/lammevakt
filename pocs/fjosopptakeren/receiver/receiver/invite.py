"""The owner's way in when no phone is: asks the app for an invitation, and prints its link (ADR 0011).
On the machine: sudo lammevakt-inviter [the app's address]"""

import sys
import urllib.error
from http.client import HTTPException

from .app import ask_app
from .settings import load


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit("usage: python -m receiver.invite <settings.toml> [the app's address]")
    try:
        settings = load(sys.argv[1])
        app = sys.argv[2] if len(sys.argv) == 3 else settings.app
        if not app:
            raise ValueError("write the app's address after the command, such as https://app.example.no")
        link = ask_app(app, settings.key, "/invitasjon")["link"]
    except urllib.error.HTTPError as error:
        why = " It does not know this machine's key: is RECEIVER_KEY in the app the key in the settings?" if error.code == 401 else ""
        sys.exit(f"no invitation: the app answered {error.code}.{why}")
    except HTTPException:
        sys.exit("no invitation: it is not Lammevakt that answers there")
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"no invitation: {error}")
    print("Open this link on the phone that is to get in. It works once, for 24 hours. Send it to nobody else.")
    print(link)


if __name__ == "__main__":
    main()
