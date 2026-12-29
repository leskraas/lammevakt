import json
import logging
import os
import re
import threading

from .store import sync


def _is_list(told):
    """{"number": 7, "accesses": {"<SHA-256 as hex>": 3}}, each hash with the app's own id for the access."""
    return (
        isinstance(told, dict)
        and type(told.get("number")) is int
        and told["number"] >= 0
        and isinstance(told.get("accesses"), dict)
        and all(re.fullmatch(r"[0-9a-f]{64}", hash) and type(id) is int for hash, id in told["accesses"].items())
    )


class Access:
    """Who may see the barn: a copy of the app's list, so that a question about a
    picture need not wake its database (ADR 0010). The app sends the whole list with
    a number that only rises. It holds hashes, never what opens the door."""

    def __init__(self, folder):
        self._file = folder / "access.json"
        self._lock = threading.Lock()
        self._list = {"number": -1, "accesses": {}}  # without a list nobody is known, and the app asks its database
        try:
            told = json.loads(self._file.read_bytes())
        except FileNotFoundError:
            return
        except (OSError, ValueError):
            told = None
        if _is_list(told):
            self._list = told
        else:
            logging.error("the list of who is in can't be read, and is asked for again")

    def find(self, hash):
        """The app's id for the access, or None."""
        return self._list["accesses"].get(hash)

    def take(self, told):
        """Keeps the list unless it is older than the one here, and gives the number of the one kept, or None for what is no
        list. Returns when it would survive a power cut, or raises OSError. It holds from now on also when it can't be stored."""
        if not _is_list(told):
            return None
        with self._lock:
            if told["number"] >= self._list["number"]:
                self._list = {"number": told["number"], "accesses": told["accesses"]}
                self._store()
            return self._list["number"]

    def _store(self):
        new = self._file.with_suffix(".new")
        with open(os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as file:
            file.write(json.dumps(self._list).encode())
            file.flush()
            os.fsync(file.fileno())
        os.replace(new, self._file)
        sync(self._file.parent)
