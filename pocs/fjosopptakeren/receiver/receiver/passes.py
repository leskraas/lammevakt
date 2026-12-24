import secrets
import time

LASTS = 15 * 60  # seconds


class Passes:
    """What lets the open page (ADR 0007) set up one camera for a short time.
    In memory only, so a restart ends them all."""

    def __init__(self):
        self._given = {}

    def give(self, what):
        now = time.monotonic()
        for old in [name for name, (until, _) in list(self._given.items()) if until <= now]:
            self._given.pop(old, None)
        name = secrets.token_urlsafe(32)
        self._given[name] = now + LASTS, what
        return name

    def opens(self, name):
        """What it was given for, or None when it is unknown or its time is out."""
        until, what = self._given.get(name, (0, None))
        return what if time.monotonic() < until else None
