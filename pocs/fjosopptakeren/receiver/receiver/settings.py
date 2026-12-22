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
    raw = tomllib.loads(Path(path).read_text(encoding="utf-8"))
    if not _filled(raw.get("key")):
        raise ValueError("the app's key is missing or empty")
    cameras = raw.get("cameras", {})
    for number, (name, password) in enumerate(cameras.items(), start=1):
        # TOML reads cam.1 = "..." as a table named cam. The wrong name is not
        # repeated: it is the password when the two were swapped.
        if not re.fullmatch(r"[a-z0-9-]+", name) or isinstance(password, dict):
            raise ValueError(
                f"the name of account number {number} under [cameras] may only hold"
                " small letters, digits and hyphens"
            )
        if not _filled(password):
            raise ValueError(f"camera {name} has no password")
    http = raw.get("http", {})
    return Settings(
        key=raw["key"],
        cameras=cameras,
        http_address=(http.get("host", "127.0.0.1"), http.get("port", 8080)),
    )
