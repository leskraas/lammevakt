import ipaddress
import re
import tomllib
from dataclasses import dataclass
from pathlib import Path

from .app import origin

LOOK_EVERY = 55  # seconds, so that ten looks fit in ten minutes


@dataclass(frozen=True)
class Look:
    """What looking for lambs needs: the owner's key, and the yes of both him and the farmer (ADR 0012)."""

    key: str
    dollars_a_day: float
    seconds: float  # from one look to the next
    address: str | None  # None: the real model. A stand-in is on this machine only


@dataclass(frozen=True)
class Settings:
    key: str
    cameras: dict[str, str]  # account name -> password
    data: Path
    ftp_address: tuple[str, int]
    http_address: tuple[str, int]
    passive_address: str | None  # None: the machine's own
    passive_ports: range | None  # None: any free port
    app: str | None  # None: no alerts are sent
    minutes: int  # without a picture, before an alert
    look: Look | None  # None: no picture is sent to a model
    dollars_a_day: float  # the most the looking may cost, also while it is off


def _filled(value):
    return isinstance(value, str) and value.strip() != ""


def _section(raw, name, default_port):
    """The section itself, and its host and port."""
    section = raw.get(name, {})
    if not isinstance(section, dict):
        raise ValueError(f"[{name}] must be a section with host and port")
    host, port = section.get("host", "127.0.0.1"), section.get("port", default_port)
    if not isinstance(host, str):
        raise ValueError(f"host under [{name}] must be an address in quotes")
    if type(port) is not int or not 0 <= port <= 65535:
        raise ValueError(f"port under [{name}] must be a number up to 65535, without quotes")
    return section, (host, port)


def _passive(ftp):
    address, ports = ftp.get("passive_address"), ftp.get("passive_ports")
    if address is not None:
        try:  # the passive reply has no room for a host name
            ipaddress.IPv4Address(address if isinstance(address, str) else "")
        except ValueError:
            raise ValueError("passive_address under [ftp] must be an IPv4 address") from None
    if ports is None:
        return address, None
    if (
        not isinstance(ports, list)
        or [type(port) for port in ports] != [int, int]
        or not 1 <= ports[0] <= ports[1] <= 65535
    ):
        raise ValueError("passive_ports under [ftp] must be [first, last], two port numbers")
    return address, range(ports[0], ports[1] + 1)


def _alerts(alerts):
    """The app's address, or None, and the limit."""
    if not isinstance(alerts, dict):
        raise ValueError("[alerts] must be a section with app and minutes")
    app, minutes = alerts.get("app", ""), alerts.get("minutes", 10)
    if type(minutes) is not int or minutes < 1:
        raise ValueError("minutes under [alerts] must be a whole number from 1 up, without quotes")
    try:
        return (origin(app) if app != "" else None), minutes
    except (AttributeError, TypeError, ValueError):
        raise ValueError("app under [alerts] must be the app's address, such as \"https://app.example.no\"") from None


def _look(look):
    """Nothing is looked at without both the key and the yes."""
    if not isinstance(look, dict):
        raise ValueError("[look] must be a section with key, sees_barn and dollars_a_day")
    key, dollars, address = look.get("key", ""), look.get("dollars_a_day", 1), look.get("address")
    if type(dollars) not in (int, float) or not 0 <= dollars <= 100:
        raise ValueError("dollars_a_day under [look] must be a number up to 100, without quotes")
    if not isinstance(key, str) or not re.fullmatch(r"[!-~]*", key.strip()):
        raise ValueError("key under [look] may only hold A-Z, a-z, digits and signs, no spaces")
    if address is not None and not (isinstance(address, str) and re.fullmatch(r"http://127\.0\.0\.1:\d+", address)):
        raise ValueError("address under [look] is for a stand-in on this machine only, such as http://127.0.0.1:9000")
    if not key.strip() or look.get("sees_barn") != "yes":
        return None
    seconds = look.get("seconds", LOOK_EVERY) if address else LOOK_EVERY  # only a stand-in is asked more often
    if type(seconds) not in (int, float) or seconds < 1:
        raise ValueError("seconds under [look] must be a number from 1 up, without quotes")
    return Look(key.strip(), dollars, seconds, address)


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
        if name == "anonymous":
            raise ValueError(
                f"account number {number} under [cameras] can't be named anonymous:"
                " FTP lets that name in with any password"
            )
        if not _filled(password):
            raise ValueError(f"account number {number} under [cameras] has no password")
    data = raw.get("data", "data")
    if not _filled(data):
        raise ValueError("data must be a folder in quotes")
    ftp, ftp_address = _section(raw, "ftp", 2121)
    _, http_address = _section(raw, "http", 8080)
    passive_address, passive_ports = _passive(ftp)
    app, minutes = _alerts(raw.get("alerts", {}))
    look = raw.get("look", {})
    return Settings(
        key=raw["key"],
        cameras=cameras,
        data=Path(data),
        ftp_address=ftp_address,
        http_address=http_address,
        passive_address=passive_address,
        passive_ports=passive_ports,
        app=app,
        minutes=minutes,
        look=_look(look),
        dollars_a_day=look.get("dollars_a_day", 1),
    )
