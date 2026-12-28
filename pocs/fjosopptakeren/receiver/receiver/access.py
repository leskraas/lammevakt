import json
import logging
import os
import re
import threading

_MOST = 1_000_000  # bytes: a list of more than 10,000 accesses


def _is_list(told):
    return (
        isinstance(told, dict)
        and type(told.get("number")) is int
        and isinstance(told.get("hashes"), list)
        and all(isinstance(one, str) and re.fullmatch(r"[0-9a-f]{64}", one) for one in told["hashes"])
    )


class Access:
    """A copy of the app's list of who is in (ADR 0010), as hashes, so that a
    request for a picture need not wake the app's database. It survives a
    restart. A no here is never the last word: the app then asks its database."""

    def __init__(self, folder):
        self._file = folder / "access.json"
        self._lock = threading.Lock()
        self._number, self._hashes = 0, frozenset()
        try:
            told = json.loads(self._file.read_bytes())
        except FileNotFoundError:
            return
        except (OSError, ValueError):
            told = None
        if _is_list(told):
            self._number, self._hashes = told["number"], frozenset(told["hashes"])
        else:
            logging.warning("the list of who is in can't be read, and the app sends it again")

    def take(self, told):
        """Keeps the whole list when it is newer than the one here, so that an old one never lets anybody back in.
        Gives the number of the list it has then. Raises OSError when it can't be stored, and keeps the old one."""
        with self._lock:
            if told["number"] > self._number:
                self._store(told)
                self._number, self._hashes = told["number"], frozenset(told["hashes"])
            return self._number

    def _store(self, told):
        new = self._file.with_suffix(".new")
        with open(os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
            json.dump({"number": told["number"], "hashes": told["hashes"]}, file)
            file.flush()
            os.fsync(file.fileno())
        os.replace(new, self._file)
        folder = os.open(self._file.parent, os.O_RDONLY)
        try:
            os.fsync(folder)
        finally:
            os.close(folder)

    def has(self, hash):
        return hash in self._hashes


def read_list(body, length):
    """The list in a request, or None when it is none."""
    told = _read(body, length)
    return told if _is_list(told) else None


def read_hash(body, length):
    """The one hash a request asks about, or None."""
    told = _read(body, length)
    hash = told.get("hash") if isinstance(told, dict) else None
    return hash if isinstance(hash, str) else None


def _read(body, length):
    try:
        length = int(length)
        return json.loads(body.read(length)) if 0 <= length <= _MOST else None
    except (TypeError, ValueError):
        return None
