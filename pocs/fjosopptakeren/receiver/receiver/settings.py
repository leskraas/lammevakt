import re
import tomllib
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    key: str
    cameras: dict[str, str]  # account name -> password
    http_address: tuple[str, int]


def _filled(value):
    return isinstance(value, str) and value.strip() != ""


def load(path):
    """Read the settings file, or raise ValueError saying what to fix.
    The message never repeats a password or the key."""
    try:
        raw = tomllib.loads(Path(path).read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as error:
        # Only the place is taken from TOML's own message: the rest can hold a name.
        place = re.search(r"\(at (line \d+, column \d+|end of document)\)$", str(error))
        raise ValueError(
            f"the settings file can't be read {place[0] if place else ''}: the key and"
            " passwords go in quotes, each name stands once, and an account name may"
            " only hold small letters, digits and hyphens"
        ) from None
    if not _filled(raw.get("key")):
        raise ValueError("the app's key is missing or empty")
    # Anything else is changed on its way in the app's header, and never matches.
    if not re.fullmatch(r"[!-~]+", raw["key"]):
        raise ValueError("the app's key may only hold A-Z, a-z, digits and signs, no spaces")
    cameras = raw.get("cameras")
    if not isinstance(cameras, dict) or not cameras:
        raise ValueError("there is no account under [cameras]")
    for number, (name, password) in enumerate(cameras.items(), start=1):
        # TOML reads cam.1 = "..." as a table named cam. The name is never
        # repeated: it is the password when the two were swapped.
        if not re.fullmatch(r"[a-z0-9-]+", name) or isinstance(password, dict):
            raise ValueError(
                f"the name of account number {number} under [cameras] may only hold"
                " small letters, digits and hyphens"
            )
        if not _filled(password):
            raise ValueError(f"account number {number} under [cameras] has no password")
    http = raw.get("http", {})
    if not isinstance(http, dict):
        raise ValueError("[http] must be a section with host and port")
    host, port = http.get("host", "127.0.0.1"), http.get("port", 8080)
    if not isinstance(host, str):
        raise ValueError("host under [http] must be an address in quotes")
    if type(port) is not int or not 0 <= port <= 65535:
        raise ValueError("port under [http] must be a number up to 65535, without quotes")
    return Settings(key=raw["key"], cameras=cameras, http_address=(host, port))
