"""The one way out to the app: a question to an address its door names for us (ADR 0011).

Run by itself it says whether the app takes alerts from this receiver. That alerts nobody."""

import json
import sys
import urllib.error
import urllib.request
from http.client import HTTPException
from urllib.parse import urlsplit

TIMEOUT = 15  # seconds: the app may have to wake its database


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # the key goes to one address only


def origin(app):
    """The app's address without what comes after the host, or ValueError. Only HTTPS, but for a test on this machine."""
    try:
        address = urlsplit(app)
        port = f":{address.port}" if address.port else ""
    except ValueError:
        address, port = urlsplit(""), ""
    if (
        not address.hostname
        or address.username is not None
        or (address.scheme != "https" and (address.scheme, address.hostname) != ("http", "127.0.0.1"))
    ):
        raise ValueError("the app's address must start with https://, such as https://app.example.no")
    return f"{address.scheme}://{address.hostname}{port}"


def ask_app(app, key, path, body=None):
    """What the app answers. Raises OSError, HTTPException or ValueError without an answer that makes sense."""
    request = urllib.request.Request(
        origin(app) + path, json.dumps(body or {}).encode(), method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.build_opener(_NoRedirect).open(request, timeout=TIMEOUT) as answer:
        return json.load(answer)


def refusal(app, key):
    """None when the app would take an alert from here and could send it, and else why not. It alerts nobody."""
    try:
        said = ask_app(app, key, "/varsel", {"check": True})
        return None if isinstance(said, dict) and said.get("ready") is True else "it is not Lammevakt that answers there"
    except urllib.error.HTTPError as error:
        error.close()
        if error.code == 401:
            return "it has another key than this receiver, or is older than its alerts"
        if error.code == 503:
            return "it can't send alerts now, and its log says why"
        return f"it answered {error.code}"
    except (OSError, HTTPException, ValueError) as error:
        return f"no answer: {type(error).__name__} {getattr(error, 'reason', '')}".strip()


def main():
    from .settings import load  # it needs `origin` from here

    try:
        settings = load(sys.argv[1])
    except (IndexError, OSError, ValueError) as error:
        sys.exit(f"{error}")
    if not settings.app:
        sys.exit("the app's address is not in the settings")
    if why := refusal(settings.app, settings.key):
        sys.exit(why)


if __name__ == "__main__":
    main()
