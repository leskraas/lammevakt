"""The list of who is in, over HTTP as the app uses it, and the command that makes an invitation."""

import hashlib
import json
import subprocess
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from tests import test_receiver
from tests.test_receiver import KEY, ROOT


def hash_of(text):
    return hashlib.sha256(text.encode()).hexdigest()


OLA, KARI = hash_of("ola"), hash_of("kari")


class AccessTest(unittest.TestCase):
    setUp, start, log, ask = test_receiver.ReceiverTest.setUp, test_receiver.ReceiverTest.start, test_receiver.ReceiverTest.log, test_receiver.ReceiverTest.ask

    def give(self, number, *hashes):
        status, _, body = self.ask("/access", method="PUT", body=json.dumps({"number": number, "hashes": hashes}).encode())
        return status, json.loads(body)

    def is_in(self, hash):
        status, _, body = self.ask("/access", method="POST", body=json.dumps({"hash": hash}).encode())
        self.assertEqual(status, 200)
        return json.loads(body)["in"]

    def test_keeps_the_newest_list_also_through_a_restart(self):
        self.start()
        self.assertFalse(self.is_in(OLA), "no list yet")
        self.assertEqual(self.give(5, OLA, KARI), (200, {"number": 5}))
        self.assertEqual(self.give(7, OLA), (200, {"number": 7}))
        self.assertEqual(self.give(6, OLA, KARI), (200, {"number": 7}), "an old list comes late")
        self.assertEqual(self.give(7, OLA, KARI), (200, {"number": 7}))
        self.assertEqual((self.is_in(OLA), self.is_in(KARI)), (True, False))
        self.process.kill()
        self.process.wait()
        self.assertEqual((self.folder / "data/access.json").stat().st_mode & 0o777, 0o600)
        self.start()
        self.assertEqual((self.is_in(OLA), self.is_in(KARI)), (True, False))
        self.assertNotIn(OLA, self.log())

    def test_a_list_that_cannot_be_read_or_stored_lets_nobody_in(self):
        (self.folder / "data").mkdir()
        (self.folder / "data/access.json").write_text('{"number": 5, "hashes": "')
        self.start()
        self.assertFalse(self.is_in(OLA))
        self.assertEqual(self.give(1, OLA)[0], 200)
        (self.folder / "data/access.new").mkdir()  # so that the next one can't be written
        self.assertEqual(self.give(2, OLA, KARI)[0], 500)
        self.assertEqual((self.is_in(OLA), self.is_in(KARI)), (True, False))

    def test_refuses_all_else(self):
        self.start()
        for method in "PUT", "POST":
            for authorization in None, "Bearer wrong", f"Bearer {OLA}":
                self.assertEqual(self.ask("/access", authorization, method, b"{}")[0], 401)
            for body in b"", b"[]", b"{", b"{}", b'{"number": true, "hashes": []}', b'{"number": 1, "hashes": ["ola"]}', b'{"hash": 1}':
                self.assertEqual(self.ask("/access", method=method, body=body)[0], 400, (method, body))
        self.assertEqual(self.ask("/access/x", method="PUT", body=b"{}")[0], 404)
        self.assertEqual(self.ask("/access")[0], 404)


class InviteTest(unittest.TestCase):
    setUp, start = test_receiver.ReceiverTest.setUp, test_receiver.ReceiverTest.start

    def app(self, status, body, headers=()):
        asked = []

        class App(BaseHTTPRequestHandler):
            def do_POST(self):
                asked.append((self.path, self.headers["Authorization"]))
                self.send_response(status)
                for name, value in headers:
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), App)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_port}", asked

    def invite(self, settings="", *more):
        self.settings.write_text(f'key = "{KEY}"\n[cameras]\ncam-1 = "made-up"\n{settings}')
        return subprocess.run([sys.executable, "-m", "receiver.invite", str(self.settings), *more], cwd=ROOT, capture_output=True, text=True, timeout=20)

    def test_prints_the_link(self):
        app, asked = self.app(200, b'{"link": "https://app.example/inn#abc"}')
        for said in self.invite(f'[alerts]\napp = "{app}/"\n'), self.invite("", app):
            self.assertEqual((said.returncode, said.stderr), (0, ""))
            self.assertIn("\nhttps://app.example/inn#abc\n", said.stdout)
        self.assertEqual(asked, [("/invitasjon", f"Bearer {KEY}")] * 2)

    def test_says_what_is_wrong_and_never_the_key(self):
        elsewhere, got = self.app(200, b'{"link": "x"}')
        moved, _ = self.app(302, b"", [("Location", f"{elsewhere}/invitasjon")])
        for app, why in (
            (None, "not in the settings"), ("http://app.example", "https://"), ("app.example", "https://"), ("http://127.0.0.1:1", "refused"),
            (self.app(401, b"")[0], "another key"), (self.app(503, b"")[0], "503"), (self.app(200, b"<html>")[0], "no invitation"), (moved, "302"),
        ):
            said = self.invite("", *([app] if app else []))
            self.assertEqual((said.returncode, said.stdout), (1, ""), app)
            self.assertIn(why, said.stderr)
            self.assertNotIn(KEY, said.stderr)
            self.assertNotIn("Traceback", said.stderr)
        self.assertEqual(got, [], "the key follows no redirect")


if __name__ == "__main__":
    unittest.main()
