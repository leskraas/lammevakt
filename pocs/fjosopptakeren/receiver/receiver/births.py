"""Has the app copy the lambings out of Fødselsuret, and prints how many there are on each side (ADR 0011).
On the machine: sudo lammevakt-hent-fodsler"""

import sys
import urllib.error
from http.client import HTTPException

from .app import ask_app
from .settings import load

WHY = {
    401: "It does not know this machine's key: is RECEIVER_KEY in the app the key in the settings?",
    404: "It is older than this command: put the new app online.",
    409: "FODSELSURET_DATABASE_URL is not set in the app.",
    503: "It could not read Fødselsuret or store the lambings, and its log says why.",
}


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: python -m receiver.births <settings.toml>")
    try:
        settings = load(sys.argv[1])
        if not settings.app:
            raise ValueError("the app's address is not in the settings")
        told = ask_app(settings.app, settings.key, "/fodsler/hent")
        old, here, left = int(told["old"]), int(told["here"]), [str(name) for name in told["left"]]
    except urllib.error.HTTPError as error:
        sys.exit(f"nothing is copied: the app answered {error.code}. {WHY.get(error.code, '')}".rstrip())
    except HTTPException:
        sys.exit("nothing is copied: it is not Lammevakt that answers there")
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(f"it is not known whether anything is copied, and it is safe to run again: {error}")
    print(f"Fødselsuret has {old} lambings, and {here} of them are in Lammevakt.")
    if left:
        print("Left as they are, since somebody has changed them in Lammevakt: " + ", ".join(left))
    if here < old:
        sys.exit("Some are missing. Run it again.")


if __name__ == "__main__":
    main()
