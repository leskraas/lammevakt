from datetime import UTC, datetime

from .store import as_text


class Progress:
    """How far each camera has come: the last time of each thing that is not
    seen in its pictures. In memory only, so a restart forgets it."""

    def __init__(self, cameras):
        self._last = {camera: {"loggedInAt": None, "wrongPasswordAt": None, "notStored": None} for camera in cameras}

    def logged_in(self, camera):
        self._last[camera]["loggedInAt"] = as_text(datetime.now(UTC))

    def wrong_password(self, name):
        # Strangers try names all day. One without an account is no camera's news.
        if name in self._last:
            self._last[name]["wrongPasswordAt"] = as_text(datetime.now(UTC))

    def not_stored(self, camera, reason):
        self._last[camera]["notStored"] = {"at": as_text(datetime.now(UTC)), "reason": reason}

    def of(self, camera):
        return dict(self._last[camera])
