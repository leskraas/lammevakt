"""The parts apart from the running program: the watch when something fails, what the app answers, the list of who is in, the
settings, the owner's command and the installer's edit of the settings."""

import json
import runpy
import shutil
import socketserver
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import tomllib
import unittest
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from receiver import app
from receiver.access import Access
from receiver.settings import load
from receiver.store import Store
from receiver.watch import Watch

from .test_receiver import GOOD, KEY, PASSWORD, PICTURE, ROOT

NIGHT = datetime(2027, 4, 7, 0, 34, 12, tzinfo=UTC)


class Apart(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)

    def an_app(self, status=200, body=b"{}", headers=()):
        """Something that answers this to everything. Gives its address, and what it is asked."""
        asked = []

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                asked.append((self.path, self.headers["Authorization"], json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
                self.send_response(status)
                for name, value in headers:
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(body)

            do_GET = do_POST

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_port}", asked


class WatchTest(Apart):
    """The clock is moved by hand, with a look every 10 seconds."""

    def setUp(self):
        super().setUp()
        self.seconds = 0.0
        clock = type("Clock", (datetime,), {"now": staticmethod(lambda zone: NIGHT + timedelta(seconds=self.seconds))})
        for what, by in ("receiver.store.datetime", clock), ("receiver.watch.datetime", clock), ("receiver.watch.time.monotonic", lambda: self.seconds):
            patcher = patch(what, by)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.settings = SimpleNamespace(cameras={"cam-1": "x"}, minutes=10, app=None, key=KEY)
        self.store = Store(self.folder, ["cam-1"])
        self.watch = Watch(self.settings, self.store)

    def go(self, seconds):
        for _ in range(0, seconds, 10):
            self.seconds += 10
            self.watch.look("cam-1")

    def test_a_disk_that_fails_holds_no_alert_back(self):
        self.settings.app, asked = self.an_app(body=b'{"told": true}')
        self.store.save("cam-1", "a.jpg", PICTURE)
        self.go(60)
        with patch.object(self.store, "last", side_effect=sqlite3.OperationalError("disk I/O error")), \
                patch.object(self.store, "keep_gap", side_effect=sqlite3.OperationalError("disk full")), self.assertLogs(level="ERROR") as log:
            self.go(3600)
        self.assertEqual([gap["to"] for _, _, gap in asked], [None], "one alert, though neither the pictures nor the gap can be reached")
        self.assertEqual(sum("can't read the pictures" in line for line in log.output), 1, "told once, not at every look")

    def test_a_camera_the_app_does_not_show_is_asked_about_seldom(self):
        self.settings.app, asked = self.an_app(404, b'{"error": "unknown camera"}')
        self.store.save("cam-1", "a.jpg", PICTURE)
        with self.assertLogs(level="WARNING") as log:
            self.go(600 + 3600)
        self.assertEqual(len(asked), 5, "every 15 minutes, in case the app's setting is changed")
        self.assertIn("the app shows another camera", log.output[0])

    def test_an_app_from_before_the_alerts_is_asked_often(self):
        self.settings.app, asked = self.an_app(404, b"<html>")
        self.store.save("cam-1", "a.jpg", PICTURE)
        with self.assertLogs(level="WARNING"):
            self.go(600 + 300)
        self.assertGreaterEqual(len(asked), 10)

    def test_no_fault_stops_the_watch(self):
        looks = []

        def look(camera):
            looks.append(camera)
            if camera == "cam-1":
                raise RuntimeError("anything")

        self.settings.cameras["cam-2"] = "x"
        self.watch.look = look
        naps = iter([None] * 3)
        with patch("receiver.watch.time.sleep", lambda _: next(naps)), self.assertLogs(level="ERROR"), self.assertRaises(StopIteration):
            self.watch.run()
        self.assertEqual(looks, ["cam-1", "cam-2"] * 3)


class AppTest(Apart):
    def test_the_check_says_whether_the_app_takes_alerts_and_sends_no_gap(self):
        address, asked = self.an_app(200, b'{"ready": true}')
        self.assertIsNone(app.refusal(address, KEY))
        self.assertEqual(asked, [("/varsel", f"Bearer {KEY}", {"check": True})])
        elsewhere, got = self.an_app()
        for answer, why in ((401,), "another key"), ((503,), "can't send alerts"), ((400,), "400"), ((200,), "not Lammevakt"), ((200, b"[]"), "not Lammevakt"), ((200, b"<html>"), "no answer"), ((307, b"", [("Location", elsewhere)]), "307"):
            said = app.refusal(self.an_app(*answer)[0], KEY)
            self.assertIn(why, said)
            self.assertNotIn(KEY, said)
        self.assertEqual(got, [], "the key follows no redirect")
        self.assertIn("no answer", app.refusal("http://127.0.0.1:1", KEY))

    def test_a_slow_app_is_let_go(self):
        with patch("receiver.app.TIMEOUT", 0.2), patch.object(self, "an_app"):
            server = HTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler)  # it takes the call, and says nothing
            self.addCleanup(server.server_close)
            before = time.monotonic()
            self.assertIn("no answer", app.refusal(f"http://127.0.0.1:{server.server_port}", KEY))
            self.assertLess(time.monotonic() - before, 5)

    def test_the_key_goes_only_over_https_or_to_this_machine(self):
        for good in "https://app.example", "https://app.example/", "https://app.example/varsler":
            self.assertEqual(app.origin(good), "https://app.example")
        for bad in "http://app.example", "app.example", "https://", "https://a:b@app.example", "http://127.0.0.1.example", "https://app.example:x", "ftp://app.example", "https://[":
            with self.assertRaises(ValueError, msg=bad):
                app.origin(bad)


class AccessTest(Apart):
    def test_a_list_that_cannot_be_read_lets_nobody_in_and_one_that_cannot_be_stored_holds_until_a_restart(self):
        ola, kari = "a" * 64, "b" * 64
        (self.folder / "access.json").write_text('{"number": 5, "accesses": "')
        with self.assertLogs(level="ERROR"):
            access = Access(self.folder)
        self.assertIsNone(access.find(ola))
        self.assertEqual(access.take({"number": 1, "accesses": {ola: 1, kari: 2}}), 1)
        self.assertEqual((self.folder / "access.json").stat().st_mode & 0o777, 0o600)
        (self.folder / "access.new").mkdir()
        with self.assertRaises(OSError):  # the app hears that it is not kept, and gives it again
            access.take({"number": 2, "accesses": {ola: 1}})
        self.assertIsNone(access.find(kari), "who is removed is out at once all the same")


class SettingsTest(Apart):
    def read(self, text):
        file = self.folder / "settings.toml"
        file.write_text(text)
        return load(file)

    def test_an_older_file_still_works_and_a_wrong_one_says_what_to_fix(self):
        for alerts, app_, minutes in ("", None, 10), ("[alerts]\n", None, 10), ('[alerts]\napp = ""\n', None, 10), ('[alerts]\napp = "https://app.example/"\nminutes = 3\n', "https://app.example", 3):
            settings = self.read(GOOD + alerts)
            self.assertEqual((settings.app, settings.minutes), (app_, minutes))
        for minutes in "0", "-1", "2.5", '"10"', "true":
            with self.assertRaisesRegex(ValueError, "minutes under .alerts. must be a whole number"):
                self.read(f"{GOOD}[alerts]\nminutes = {minutes}\n")
        for address in '"app.example"', '"http://app.example"', "1":
            with self.assertRaisesRegex(ValueError, "app under .alerts. must be the app's address"):
                self.read(f"{GOOD}[alerts]\napp = {address}\n")
        with self.assertRaisesRegex(ValueError, "must be a section"):
            self.read("alerts = 1\n" + GOOD)

    def test_the_installer_puts_the_apps_address_in_any_settings_file(self):
        with_app = runpy.run_path(str(ROOT / "deploy/fill_in.py"))["with_app"]
        new = "https://new.example"
        for text, minutes in (GOOD, 10), (GOOD.rstrip("\n"), 10), (GOOD + '[alerts]\n# app = "x"\nminutes = 7\n', 7), \
                (GOOD + '[alerts]\nminutes = 7\n', 7), (GOOD.replace("[cameras]", '[alerts]\nminutes = 7\napp = "https://old.example"  # ours\n[cameras]'), 7):
            changed = with_app(text, new)
            self.assertEqual(tomllib.loads(changed)["alerts"], {"app": new, "minutes": minutes})
            self.assertEqual(with_app(changed, new), changed, "twice is once")
            self.assertEqual({**tomllib.loads(changed), "alerts": 0}, {**tomllib.loads(text), "alerts": 0})


class InviteTest(Apart):
    def no_http(self):
        """The address of something that answers, but not by HTTP."""
        server = socketserver.TCPServer(("127.0.0.1", 0), lambda call, *_: (call.recv(65536), call.sendall(b"SSH-2.0\r\n")))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_address[1]}"

    def invite(self, settings="", *more):
        file = self.folder / "settings.toml"
        file.write_text(GOOD + settings)
        return subprocess.run([sys.executable, "-m", "receiver.invite", str(file), *more], cwd=ROOT, capture_output=True, text=True, timeout=20)

    def test_prints_the_link(self):
        address, asked = self.an_app(body=b'{"link": "https://app.example/inn#abc"}')
        for said in self.invite(f'[alerts]\napp = "{address}/"\n'), self.invite("", address):
            self.assertEqual((said.returncode, said.stderr), (0, ""))
            self.assertIn("\nhttps://app.example/inn#abc\n", said.stdout)
        self.assertEqual(asked, [("/invitasjon", f"Bearer {KEY}", {})] * 2)

    def test_says_what_is_wrong_and_never_a_secret(self):
        elsewhere, got = self.an_app(body=b'{"link": "x"}')
        for address, why in (
            (None, "write the app's address"), ("http://app.example", "https://"), ("http://127.0.0.1:1", "refused"), (self.an_app(401)[0], "RECEIVER_KEY"),
            (self.an_app(503)[0], "503"), (self.no_http(), "not Lammevakt"), (self.an_app(200, b"<html>")[0], "no invitation"), (self.an_app(302, b"", [("Location", elsewhere)])[0], "302"),
        ):
            said = self.invite("", *([address] if address else []))
            self.assertEqual((said.returncode, said.stdout), (1, ""), address)
            self.assertIn(why, said.stderr)
            for secret in KEY, PASSWORD, "Traceback":
                self.assertNotIn(secret, said.stderr)
        self.assertEqual(got, [])


if __name__ == "__main__":
    unittest.main()
