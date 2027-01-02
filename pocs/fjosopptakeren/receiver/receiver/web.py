import hmac
import json
import logging
import re
import sqlite3
from datetime import UTC, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .passes import Passes, Setup
from .store import as_text
from .tries import CodeTries

# The page that finds the camera from the phone in the barn, open to all (ADR 0007). Nothing of the farm's is in it.
OPEN = {path: (content_type, (Path(__file__).parent / file).read_bytes()) for path, content_type, file in (
    ("/kamera", "text/html; charset=utf-8", "kamera.html"),
    ("/kamera.js", "text/javascript; charset=utf-8", "kamera.js"),
    ("/kamera.css", "text/css; charset=utf-8", "kamera.css"),
)}
LONGEST = 1_000_000  # bytes in a question: some thousand accesses
PASS = "/kamera/pass"  # opens with a pass, and never with the key
OPEN_HEADERS = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    # http: is the camera, whose address nobody knows beforehand.
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src http:; connect-src http:;"
                               " base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}


def _picture(row):
    return {"id": row[0], "receivedAt": row[1]}


def _ten_minutes(text):
    """When the ten minutes start, from an address such as 2027-04-07T00:20Z, or None."""
    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d0Z", text):
        return None
    try:
        return datetime.strptime(text, "%Y-%m-%dT%H:%MZ").replace(tzinfo=UTC)
    except ValueError:
        return None


def web_server(settings, store, progress, access, lambings):
    tries = CodeTries()
    passes = Passes()
    accounts = {camera: {"port": settings.ftp_address[1], "user": camera, "password": password} for camera, password in settings.cameras.items()}

    class Handler(BaseHTTPRequestHandler):
        timeout = 10

        def parse_request(self):
            # Checked here, before the method and the address are looked at.
            if not super().parse_request():
                return False
            if self.command == "GET" and (self.path in OPEN or self.path == PASS):
                return True
            sent = self.headers.get("Authorization", "").encode("latin-1", "replace")
            if hmac.compare_digest(sent, f"Bearer {settings.key}".encode()):
                return True
            self._json(401, {"error": "key missing or wrong"})
            return False

        def do_GET(self):
            if self.path in OPEN:
                return self._answer(200, *OPEN[self.path], OPEN_HEADERS)
            if self.path == PASS:
                return self._setup_for_pass()
            match = re.fullmatch(r"/cameras/([^/]+)/(newest|day|week|setup|(pictures|ten-minutes)/([^/]+))", self.path)
            start = _ten_minutes(match[4]) if match and match[3] == "ten-minutes" else None
            if not match or (match[3] == "ten-minutes" and not start):
                return self._json(404, {"error": "unknown address"})
            camera, asked, of, id = match.groups()
            if camera not in settings.cameras:
                return self._json(404, {"error": "unknown camera"})
            if asked == "setup":
                return self._json(200, {"camera": camera, "ftp": accounts[camera], **progress.of(camera)})
            try:
                if asked == "newest":
                    found = store.newest(camera)
                elif asked == "day":
                    found = store.day(camera)
                elif asked == "week":
                    found = store.week(camera)
                elif of == "ten-minutes":
                    found = store.ten_minutes(camera, start)
                else:
                    found = store.read(camera, id)
            except (OSError, sqlite3.Error):
                logging.exception("pictures can't be read camera=%s", camera)
                return self._json(500, {"error": "the pictures can't be read"})
            # Sent out here: an app that has hung up is an OSError too, and says nothing about the disk.
            if asked == "newest":
                return self._json(200, {"camera": camera, "picture": found and {**_picture(found), "isFirst": found[2]},
                                        "alertMinutes": settings.minutes if settings.app else None, "underWay": lambings.now()})
            if asked == "day":
                day = {"now": found.now, "before": found.before, "pictures": [_picture(row) for row in found.pictures],
                       "gaps": [{"from": a, "to": b} for a, b in found.gaps]}
                return self._json(200, {"camera": camera, **day})
            if asked == "week":
                now, first, pictures = found
                return self._json(200, {"now": now, "first": first, "pictures": pictures})
            if of == "ten-minutes":
                return self._json(200, {"camera": camera, "now": found.now, "pictures": [_picture(row) for row in found.pictures],
                                        "before": found.before and _picture(found.before), "after": found.after and _picture(found.after)})
            if found is None:
                return self._json(404, {"error": "unknown picture"})
            self._answer(200, "image/jpeg", found)

        def _setup_for_pass(self):
            """The account that can only upload, whether it has logged in, and when the last two pictures came, newest first. Never a picture."""
            setup = passes.opens(self.headers.get("Authorization", "").removeprefix("Bearer "))
            if not setup:
                return self._json(401, {"error": "pass missing or out of time"}, OPEN_HEADERS)
            reached = progress.of(setup.camera)
            try:
                pictures = store.last_two(setup.camera)
            except (OSError, sqlite3.Error):
                logging.exception("pictures can't be read camera=%s", setup.camera)
                return self._json(500, {"error": "the pictures can't be read"}, OPEN_HEADERS)
            self._json(200, {"now": as_text(datetime.now(UTC)), "app": setup.app, "ftp": {"host": setup.host, **accounts[setup.camera]},
                             "loggedInAt": reached["loggedInAt"], "wrongPasswordAt": reached["wrongPasswordAt"], "picturesAt": pictures}, OPEN_HEADERS)

        def _give_pass(self, camera):
            """The app tells its own address, and the receiver's host name, which only the app knows."""
            if camera not in settings.cameras:
                return self._json(404, {"error": "unknown camera"})
            if not settings.passive_address:
                return self._json(409, {"error": "passive_address is not set"})
            try:
                told = self._sent()
                setup = Setup(camera, told["host"], told["app"])
            except (KeyError, TypeError, ValueError):
                setup = None
            if not setup or not all(isinstance(part, str) and part for part in setup):
                return self._json(400, {"error": "host and app are missing"})
            self._json(200, {"address": settings.passive_address, "pass": passes.give(setup)})

        def _sent(self):
            """The JSON in the question. Raises ValueError or TypeError without any."""
            length = int(self.headers["Content-Length"])
            if not 0 <= length <= LONGEST:
                raise ValueError("too long")
            return json.loads(self.rfile.read(length))

        def do_PUT(self):
            """The app's whole list of who is in, or its lambings under way. An older one than ours changes nothing, and the answer has the number we keep."""
            kept = {"/access": access, "/lambings": lambings}.get(self.path)
            if not kept:
                return self._json(404, {"error": "unknown address"})
            try:
                number = kept.take(self._sent())
            except (TypeError, ValueError):
                number = None
            except OSError:
                logging.exception("what the app gave can't be stored address=%s", self.path)
                return self._json(500, {"error": "the list can't be stored"})
            if number is None:
                return self._json(400, {"error": "not a list"})
            self._json(200, {"number": number})

        def _find_access(self):
            """The hash comes in the body, so that no address holds one. A null is no refusal: the app then asks its database."""
            try:
                hash = self._sent()["hash"]
            except (KeyError, TypeError, ValueError):
                hash = None
            if not isinstance(hash, str):
                return self._json(400, {"error": "hash is missing"})
            self._json(200, {"access": access.find(hash)})

        def do_POST(self):
            if self.path == "/access":
                return self._find_access()
            if asked := re.fullmatch(r"/cameras/([^/]+)/pass", self.path):
                return self._give_pass(asked[1])
            # The app has compared the code: only what it found comes here, never the code.
            match = re.fullmatch(r"/code/(right|wrong)", self.path)
            if not match:
                return self._json(404, {"error": "unknown address"})
            answer, until = tries.take(match[1] == "right")
            self._json(200, {"answer": answer, "until": until and as_text(until)})

        def _json(self, status, body, headers=None):
            self._answer(status, "application/json", json.dumps(body).encode(), headers)

        def _answer(self, status, content_type, data, headers=None):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            for name, value in (headers or {}).items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *args):
            pass  # the page asks every few seconds

    return ThreadingHTTPServer(settings.http_address, Handler)
