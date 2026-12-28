"""How the receiver calls the app (ADR 0011): one address from the settings, with the key the two share.

Run by itself it asks whether the app takes alerts from this receiver. That alerts nobody."""

import http.client
import json
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit

PATIENCE = 20  # seconds. The app has its answer within 10, after it has started


class Stay(urllib.request.HTTPRedirectHandler):
    """The key goes to the one address in the settings, and nowhere it points. urllib would send it on."""

    def redirect_request(self, *args):
        return None


def origin(address):
    """The address as we call it, or None when the key can't be sent there: only over https, or to this machine for the tests."""
    try:
        parts = urlsplit(address)
        parts.port  # raises when it is none
    except (AttributeError, TypeError, ValueError):
        return None
    is_safe = parts.scheme == "https" or (parts.scheme == "http" and parts.hostname == "127.0.0.1")
    if not is_safe or not parts.hostname or parts.username is not None or parts.path not in ("", "/") or parts.query or parts.fragment:
        return None
    if not address.isascii() or any(sign.isspace() for sign in address):
        return None
    return f"{parts.scheme}://{parts.netloc}"


class App:
    def __init__(self, address, key):
        self.address, self._key = address, key

    def tell(self, gap):
        """Tells of a gap in the pictures. Gives None when every phone has been told, and else what went wrong, without the key."""
        status, answer = self._post("/varsel", gap)
        if status is None:
            return answer
        if status != 200:
            return f"the app answered {status}"
        # Something else at that address could say 200 to anything, and then nobody would be alerted.
        return None if isinstance(answer, dict) and type(answer.get("told")) is int else "it is not the app that answers there"

    def takes_alerts(self):
        """None when the app would take an alert from here, and else why not. What is sent is no gap, so it alerts nobody."""
        status, answer = self._post("/varsel", {})
        if status == 400:
            return None
        if status == 401:
            return "it has another key than this receiver, or is older than the alerts"
        return answer if status is None else f"it answered {status}"

    def _post(self, path, body):
        """The status and the JSON, or None and why there was no answer."""
        question = urllib.request.Request(
            self.address + path, method="POST", data=json.dumps(body).encode(),
            headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.build_opener(Stay).open(question, timeout=PATIENCE) as answer:
                return answer.status, _json(answer.read(10_000))
        except urllib.error.HTTPError as error:
            with error:
                return error.code, None
        except (OSError, ValueError, http.client.HTTPException) as error:
            why = getattr(error, "reason", None) or error
            return None, f"no answer: {type(why).__name__} {why}"


def _json(body):
    try:
        return json.loads(body)
    except ValueError:
        return None


def main():
    from .settings import load  # it needs `origin` from here

    try:
        settings = load(sys.argv[1])
    except (IndexError, OSError, ValueError) as error:
        sys.exit(f"{error}")
    if not settings.app:
        sys.exit("the app's address is not in the settings")
    if why := App(settings.app, settings.key).takes_alerts():
        sys.exit(why)


if __name__ == "__main__":
    main()
