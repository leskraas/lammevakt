import json
import logging
import threading

from .store import write_safely


def _is_copy(told):
    return (
        isinstance(told, dict)
        and type(told.get("number")) is int
        and told["number"] >= 0
        and (told.get("next") is None or isinstance(told["next"], str))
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
