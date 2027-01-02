"""Turns the looking for lambs on or off, for the owner. It asks for the model's key without showing it, and for both yeses
(ADR 0008, 0012). On the machine: sudo lammevakt-modell"""

import getpass
import json
import re
import sys
from pathlib import Path

from .rewrite import put, rewrite
from .settings import load

COMMENT = "Looking for lambs. No picture is sent to the model without both the key and the yes (ADR 0012)."
YES = "ja"


def _says_yes(question):
    return input(f"{question} Skriv {YES}: ").strip().lower() == YES


def _with(text, key, sees_barn):
    return put(put(text, "look", "key", json.dumps(key), COMMENT), "look", "sees_barn", json.dumps(sees_barn))


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: python -m receiver.model <settings.toml>")
    try:
        file = Path(sys.argv[1])
        text, now = file.read_text(encoding="utf-8"), load(file)
        print(f"Lammevakt leter {'etter lam nå' if now.look else 'ikke etter lam nå'}.")
        if now.look and _says_yes("Vil du slå av letingen?"):
            rewrite(file, _with(text, "", ""))
            return print("Slått av. Nøkkelen er slettet herfra.")
        if now.look and not _says_yes("Vil du bytte nøkkel?"):
            return sys.exit(1)
        if not now.app:
            return sys.exit("Ikke slått på: adressen til Lammevakt mangler. Kjør install.sh med den først.")
        print(f"Bilder fra fjøset blir sendt til Claude hvert minutt, for høyst {now.dollars_a_day:g} dollar i døgnet.")
        if not _says_yes("Har bonden sagt ja til det?") or not _says_yes("Sier du selv ja til det?"):
            return sys.exit("Ikke endret. Begge må si ja.")
        key = getpass.getpass("Nøkkelen til Claude, fra et eget område med en grense for bruk. Den vises ikke: ").strip()
        if not re.fullmatch(r"[!-~]{20,}", key):
            return sys.exit("Ikke endret: det så ikke ut som en nøkkel.")
        rewrite(file, _with(text, key, "yes"))
        print("Slått på. Se på Fjøset om ti minutter: svarer ikke Claude, står det der.")
    except (EOFError, KeyboardInterrupt):
        sys.exit("\nIkke endret.")
    except (OSError, ValueError) as error:
        sys.exit(f"Ikke endret: {error}")


if __name__ == "__main__":
    main()
