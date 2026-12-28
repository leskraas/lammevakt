"""The one way out to the app: a question to an address its door names for us (ADR 0011)."""

import json
import urllib.request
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
    """What the app answers. Raises OSError or ValueError without an answer that makes sense."""
    request = urllib.request.Request(
        origin(app) + path, json.dumps(body or {}).encode(), method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.build_opener(_NoRedirect).open(request, timeout=TIMEOUT) as answer:
        return json.load(answer)
