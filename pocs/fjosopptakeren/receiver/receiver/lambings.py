import json
import logging
import threading
import time
from datetime import UTC, datetime

from .app import OFTEN, tell
from .store import write_safely


def _is_time(text):
    try:
        return datetime.fromisoformat(text).tzinfo is not None
    except (TypeError, ValueError):
        return False


def _is_copy(told):
    return (
        isinstance(told, dict)
        and type(told.get("number")) is int
        and told["number"] >= 0
        and (told.get("next") is None or _is_time(told["next"]))
        and isinstance(told.get("lambings"), list)
    )


class Lambings:
    """The lambings under way as the app wants them shown, and when it wants to be called next (ADR 0013). Handed out with
    the newest picture, so that «Fjøset» need not wake the database. What is in them is the app's own."""

    def __init__(self, folder):
        self._file = folder / "lambings.json"
        self._lock = threading.Lock()
        self._copy = {"number": -1, "next": None, "lambings": []}
        try:
            told = json.loads(self._file.read_bytes())
        except FileNotFoundError:
            return
        except (OSError, ValueError):
            told = None
        if _is_copy(told):
            self._copy = told
        else:
            logging.error("the lambings under way can't be read, and come with the next change")

    def now(self):
        return {"number": self._copy["number"], "lambings": self._copy["lambings"]}

    def take(self, told):
        """Keeps the copy unless it is older than the one here, and gives the number of the one kept, or None for what is no
        copy. It holds from now on also when it can't be stored, which raises OSError."""
        if not _is_copy(told):
            return None
        with self._lock:
            if told["number"] >= self._copy["number"]:
                self._copy = {name: told.get(name) for name in ("number", "next", "lambings")}
                write_safely(self._file, json.dumps(self._copy).encode())
            return self._copy["number"]

    def next(self):
        """When the app wants to be called, as it wrote it, or None."""
        return self._copy["next"]

    def called(self, next):
        """The app has done all that was due at this time. One it has set meanwhile stands."""
        with self._lock:
            if self._copy["next"] == next:
                self._copy = {**self._copy, "next": None}
                write_safely(self._file, json.dumps(self._copy).encode())


class Clock:
    """Calls the app at the one time it has set, and again every 30 seconds until it says that all is done (ADR 0013). It
    knows nothing of what is due. The time is on the disk, so one that passes while the machine is down is kept."""

    def __init__(self, settings, lambings):
        self._settings = settings
        self._lambings = lambings
        self._next_try = 0  # by the clock that never jumps

    def run(self):
        while True:
            try:
                self.look()
            except Exception:  # the clock must go on, whatever it met
                logging.exception("the clock could not call the app")
            time.sleep(1)

    def look(self):
        next = self._lambings.next()
        if next is None or datetime.fromisoformat(next) > datetime.now(UTC) or time.monotonic() < self._next_try:
            return
        said = tell(self._settings, "/klokka", {}, yes="done")
        self._next_try = time.monotonic() + OFTEN if said.why else 0
        if said.why:
            # It answers 200 when it has run and there is more to do, such as an alert that did not get through.
            return logging.warning("the clock is not done at=%s: %s", next, "the app has more to do" if said.answer.get("done") is False else said.why)
        logging.info("the clock called the app at=%s", next)
        self._lambings.called(next)
