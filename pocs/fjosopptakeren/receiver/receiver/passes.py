import secrets
import time
from typing import NamedTuple

LASTS = 15 * 60  # seconds


class Setup(NamedTuple):
    """What a pass is for."""

    camera: str
    host: str  # the receiver's name, for the camera
    app: str  # the app's address, for the page


class Passes:
    """What lets the open page (ADR 0007) set up one camera for a short time.
    In memory only, so a restart ends them all."""

    def __init__(self):
        self._given = {}

    def give(self, setup):
        """A new pass. It is a secret: never log it."""
        now = time.monotonic()
        for old in [given for given, (until, _) in list(self._given.items()) if until <= now]:
            self._given.pop(old, None)
        new = secrets.token_urlsafe(32)
        self._given[new] = now + LASTS, setup
        return new

    def opens(self, given):
        """The setup it was given for, or None when it is unknown or its time is out."""
        until, setup = self._given.get(given, (0, None))
        return setup if time.monotonic() < until else None
